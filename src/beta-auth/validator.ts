import { createSubsystemLogger } from "../logging/subsystem.js";

const log = createSubsystemLogger("beta-auth");

export interface BetaValidationResult {
  valid: boolean;
  reason?: string;
}

const TIMEOUT_MS = 5_000;

export async function validateBetaKey(key: string): Promise<BetaValidationResult> {
  const url = process.env.SUPABASE_VALIDATE_KEY_URL;
  if (!url) {
    log.warn("SUPABASE_VALIDATE_KEY_URL is not configured — beta key validation disabled");
    return { valid: false, reason: "Auth service not configured" };
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      const anonKey = process.env.SUPABASE_ANON_KEY;
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (anonKey) {
        headers["Authorization"] = `Bearer ${anonKey}`;
      }

      const response = await fetch(url, {
        method: "POST",
        headers,
        body: JSON.stringify({ key }),
        signal: controller.signal,
      });
      clearTimeout(timer);

      if (!response.ok) {
        const body = await response.text().catch(() => "");
        log.warn(`beta key validation returned HTTP ${response.status}: ${body}`);
        try {
          const parsed = JSON.parse(body) as { valid?: boolean; reason?: string };
          if (typeof parsed.reason === "string") {
            return { valid: false, reason: parsed.reason };
          }
        } catch {
          // not JSON — fall through to generic message
        }
        return { valid: false, reason: "Validation service unavailable. Try again." };
      }

      const body = (await response.json()) as { valid?: boolean; reason?: string };
      return {
        valid: body.valid === true,
        reason: typeof body.reason === "string" ? body.reason : undefined,
      };
    } finally {
      clearTimeout(timer);
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    log.error(`beta key validation failed: ${message}`);
    return { valid: false, reason: "Validation service unavailable. Try again." };
  }
}
