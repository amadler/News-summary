import type { UsageTracker } from "./tracker.js";

// ──────────────────────────────────────────────
// Types
// ──────────────────────────────────────────────

export interface RateLimitConfig {
  service: string;
  maxRPM: number;
  maxTPM?: number; // tokens per minute
}

export interface RateLimitCheckResult {
  passed: boolean;
  warnings: string[];
}

// ──────────────────────────────────────────────
// RateLimitGuard
// ──────────────────────────────────────────────

export class RateLimitGuard {
  constructor(
    private tracker: UsageTracker,
    private limits: RateLimitConfig[],
  ) {}

  /**
   * Sprawdź czy można wykonać request.
   * Zwraca wynik z ewentualnymi ostrzeżeniami.
   * Nie rzuca błędem — tylko ostrzega.
   */
  check(service: string): RateLimitCheckResult {
    const limit = this.limits.find((l) => l.service === service);
    if (!limit) return { passed: true, warnings: [] };

    const warnings: string[] = [];

    // Check RPM
    const rpm = this.tracker.getRequestCount(service, 1);
    if (rpm >= limit.maxRPM * 0.8) {
      warnings.push(
        `⚠️ [RateLimit] ${service}: ${rpm}/${limit.maxRPM} RPM — blisko limitu`,
      );
    }

    // Check TPM (tokens per minute)
    if (limit.maxTPM) {
      const tpm = this.tracker.getTokenUsage(service, 1);
      if (tpm.totalTokens >= limit.maxTPM * 0.8) {
        warnings.push(
          `⚠️ [RateLimit] ${service}: ${tpm.totalTokens}/${limit.maxTPM} TPM — blisko limitu`,
        );
      }
    }

    return {
      passed: rpm < limit.maxRPM,
      warnings,
    };
  }

  /**
   * Wyświetl ostrzeżenia jeśli istnieją.
   */
  printWarnings(service: string): void {
    const result = this.check(service);
    for (const warning of result.warnings) {
      console.warn(warning);
    }
  }
}