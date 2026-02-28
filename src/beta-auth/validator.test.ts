import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { validateBetaKey } from "./validator.js";

describe("validateBetaKey", () => {
  const originalEnv = process.env.SUPABASE_VALIDATE_KEY_URL;

  beforeEach(() => {
    delete process.env.SUPABASE_VALIDATE_KEY_URL;
  });

  afterEach(() => {
    vi.restoreAllMocks();
    if (originalEnv !== undefined) {
      process.env.SUPABASE_VALIDATE_KEY_URL = originalEnv;
    } else {
      delete process.env.SUPABASE_VALIDATE_KEY_URL;
    }
  });

  test("returns invalid when SUPABASE_VALIDATE_KEY_URL is not set", async () => {
    const result = await validateBetaKey("BETA-TEST-1234-XXXX");
    expect(result.valid).toBe(false);
    expect(result.reason).toBe("Auth service not configured");
  });

  test("returns valid on HTTP 200 with valid response", async () => {
    process.env.SUPABASE_VALIDATE_KEY_URL = "https://example.com/validate-key";
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ valid: true }),
    });
    vi.stubGlobal("fetch", mockFetch);

    const result = await validateBetaKey("BETA-REAL-KEY0-ABCD");
    expect(result.valid).toBe(true);
    expect(result.reason).toBeUndefined();
    expect(mockFetch).toHaveBeenCalledOnce();
    const [url, opts] = mockFetch.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://example.com/validate-key");
    expect(JSON.parse(opts.body as string)).toEqual({ key: "BETA-REAL-KEY0-ABCD" });
  });

  test("returns invalid with reason from valid JSON on HTTP 200", async () => {
    process.env.SUPABASE_VALIDATE_KEY_URL = "https://example.com/validate-key";
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ valid: false, reason: "Key deactivated" }),
      }),
    );

    const result = await validateBetaKey("BETA-DEAD-KEY0-XXXX");
    expect(result.valid).toBe(false);
    expect(result.reason).toBe("Key deactivated");
  });

  test("returns invalid on non-200 response with JSON reason", async () => {
    process.env.SUPABASE_VALIDATE_KEY_URL = "https://example.com/validate-key";
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 403,
        text: async () => JSON.stringify({ valid: false, reason: "Daily limit reached" }),
      }),
    );

    const result = await validateBetaKey("BETA-RATE-LIMT-XXXX");
    expect(result.valid).toBe(false);
    expect(result.reason).toBe("Daily limit reached");
  });

  test("returns generic error on non-200 without JSON body", async () => {
    process.env.SUPABASE_VALIDATE_KEY_URL = "https://example.com/validate-key";
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 500,
        text: async () => "Internal Server Error",
      }),
    );

    const result = await validateBetaKey("BETA-TEST-1234-XXXX");
    expect(result.valid).toBe(false);
    expect(result.reason).toBe("Validation service unavailable. Try again.");
  });

  test("returns generic error on network failure", async () => {
    process.env.SUPABASE_VALIDATE_KEY_URL = "https://example.com/validate-key";
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("fetch failed")));

    const result = await validateBetaKey("BETA-TEST-1234-XXXX");
    expect(result.valid).toBe(false);
    expect(result.reason).toBe("Validation service unavailable. Try again.");
  });

  test("never throws", async () => {
    process.env.SUPABASE_VALIDATE_KEY_URL = "https://example.com/validate-key";
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(() => {
        throw new Error("synchronous explosion");
      }),
    );

    const result = await validateBetaKey("BETA-TEST-1234-XXXX");
    expect(result.valid).toBe(false);
    expect(result.reason).toBe("Validation service unavailable. Try again.");
  });
});
