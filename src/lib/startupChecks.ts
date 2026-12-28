import { getIpHashSecret } from "@/lib/hashIp";
import { getSurveyKeySecret } from "@/lib/surveyKeys";

/**
 * Stop the server when a required secret is missing. Throwing is not enough:
 * Next.js logs the error but keeps running and answers every request with 500.
 */
export function checkStartupSecrets(): void {
  try {
    getIpHashSecret();
    // In development only surveys need this, so the inbox still works without.
    if (process.env.NODE_ENV === "production") getSurveyKeySecret();
  } catch (error) {
    console.error(`Startup failed: ${(error as Error).message}`);
    process.exit(1);
  }
}
