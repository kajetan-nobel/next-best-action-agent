import { z } from "zod";
import {
  applyJitter,
  BACKOFF_MS,
  defaultDelay,
  MAX_ATTEMPTS,
  type DelayFn,
} from "./backoff";

export type RetryResult<T> =
  | { success: true; data: T }
  | { success: false; error: string; attempts: number };

function formatError(error: unknown): string {
  if (error instanceof z.ZodError) {
    return `Validation failed: ${error.message}`;
  }
  if (error instanceof Error) {
    return error.message;
  }
  return String(error);
}

export async function retryWithBackoff<T>(
  fn: () => Promise<T>,
  options: { delay?: DelayFn } = {},
): Promise<RetryResult<T>> {
  const { delay = defaultDelay } = options;
  let lastError = "Unknown error";

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      const value = await fn();
      return { success: true, data: value };
    } catch (error) {
      lastError = formatError(error);

      if (attempt < MAX_ATTEMPTS) {
        const backoffIndex = attempt - 1;
        const baseMs =
          BACKOFF_MS[backoffIndex] ?? BACKOFF_MS[BACKOFF_MS.length - 1];
        await delay(applyJitter(baseMs));
      }
    }
  }

  return {
    success: false,
    error: lastError,
    attempts: MAX_ATTEMPTS,
  };
}
