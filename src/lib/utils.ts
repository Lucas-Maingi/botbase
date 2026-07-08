import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_RE.test(value);
}

/** Session IDs come from untrusted browsers — allow only a safe alphabet. */
export function isValidSessionId(value: unknown): value is string {
  return (
    typeof value === 'string' && /^[A-Za-z0-9_-]{8,64}$/.test(value)
  );
}

/** Rough token estimate (≈4 chars/token) for usage analytics. */
export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}
