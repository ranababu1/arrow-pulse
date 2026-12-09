import { createHmac } from 'node:crypto';
import type { TournamentKind } from './period';

export function makeSeed(secret: string, kind: TournamentKind, periodId: string): string {
  return createHmac('sha256', secret).update(`${kind}:${periodId}`).digest('hex');
}

/** Parse MONTHLY_LEADERBOARDS. Never throws; returns {} on missing/invalid input. */
export function parseMonthlyLeaderboards(raw: string | undefined, warn: (msg: string) => void = () => {}): Record<string, string> {
  if (raw === undefined || raw.trim() === '') return {};
  try {
    const v: unknown = JSON.parse(raw);
    if (v === null || typeof v !== 'object' || Array.isArray(v)) {
      warn('MONTHLY_LEADERBOARDS must be a JSON object; ignoring it');
      return {};
    }
    const out: Record<string, string> = {};
    for (const [k, val] of Object.entries(v as Record<string, unknown>)) {
      if (/^\d{4}-(0[1-9]|1[0-2])$/.test(k) && typeof val === 'string' && val.length > 0) out[k] = val;
    }
    return out;
  } catch {
    warn('MONTHLY_LEADERBOARDS is not valid JSON; ignoring it');
    return {};
  }
}

export function assertSeedSecret(secret: string | undefined): string {
  if (!secret || secret.length < 32) {
    throw new Error('SEED_SECRET is missing or shorter than 32 characters. Generate one with: openssl rand -hex 32');
  }
  return secret;
}
