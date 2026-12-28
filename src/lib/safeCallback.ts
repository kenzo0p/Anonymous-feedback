/**
 * Where to go after sign-in. Only paths on this site are allowed; otherwise a
 * crafted sign-in link could send people to someone else's website.
 */
export function safeCallback(value: string | null | undefined): string {
  const fallback = "/dashboard";
  if (!value?.startsWith("/")) return fallback;
  try {
    const base = "http://site.invalid";
    const url = new URL(value, base);
    return url.origin === base ? url.pathname + url.search : fallback;
  } catch {
    return fallback;
  }
}
