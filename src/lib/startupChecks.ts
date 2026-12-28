import { getIpHashSecret } from "@/lib/hashIp";

/**
 * Stop the server when a required secret is missing. Throwing is not enough:
 * Next.js logs the error but keeps running and answers every request with 500.
 */
export function checkStartupSecrets(): void {
  try {
    getIpHashSecret();
  } catch (error) {
    console.error(`Startup failed: ${(error as Error).message}`);
    process.exit(1);
  }
}
