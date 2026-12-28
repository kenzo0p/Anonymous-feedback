import { createHash } from "crypto";

/**
 * The secret mixed into every IP hash. A default value would be public (this
 * repo is), so production refuses to run without a real one.
 */
export function getIpHashSecret(): string {
  const secret =
    process.env.IP_HASH_SALT?.trim() || process.env.NEXTAUTH_SECRET?.trim();
  if (secret) return secret;
  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "Set IP_HASH_SALT (or NEXTAUTH_SECRET) before starting in production."
    );
  }
  return "whistr-dev-salt";
}

// Lets a recipient block a sender without us storing the raw IP. This is a
// pseudonym, not anonymity: there are only about 4 billion IPv4 addresses, so
// anyone holding the secret could hash them all and find a match.
export function hashIp(ip: string): string {
  return createHash("sha256").update(`${getIpHashSecret()}:${ip}`).digest("hex");
}
