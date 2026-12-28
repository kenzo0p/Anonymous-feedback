/** Next.js runs this once when the server starts, before any request. */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { checkStartupSecrets } = await import("@/lib/startupChecks");
    checkStartupSecrets();
  }
}
