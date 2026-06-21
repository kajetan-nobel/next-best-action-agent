export const MAX_ATTEMPTS = 4;
export const BACKOFF_MS = [500, 1000, 5000] as const;

export type DelayFn = (ms: number) => Promise<void>;

export const defaultDelay: DelayFn = (ms) =>
  new Promise((resolve) => setTimeout(resolve, ms));

export function applyJitter(baseMs: number): number {
  const jitterFactor = 0.25;
  const min = baseMs * (1 - jitterFactor);
  const max = baseMs * (1 + jitterFactor);
  return Math.round(min + Math.random() * (max - min));
}
