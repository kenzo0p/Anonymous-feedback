import { randomInt } from "crypto";

/** A 6-digit email code from a secure random source (not Math.random). */
export function generateCode(): string {
  return randomInt(100_000, 1_000_000).toString();
}
