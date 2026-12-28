import type { Account, Profile } from "next-auth";
import UserModel from "@/model/User.model";

/** One spelling per address, so Om@x.com and om@x.com are the same person. */
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/**
 * Find an account by email, ignoring capital letters. New accounts are saved
 * in lowercase; the slower second lookup is only for older mixed-case ones.
 */
export async function findUserByEmail(email: string) {
  const normalized = normalizeEmail(email);
  const exact = await UserModel.findOne({ email: normalized });
  if (exact?.isVerified) return exact;
  const pattern = normalized.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const older = await UserModel.findOne({
    email: { $regex: `^${pattern}$`, $options: "i" },
    isVerified: true,
  });
  return older ?? exact;
}

/**
 * Return the email a social login really proved, or null when the provider
 * does not say it is verified. A null result must block the sign-in.
 */
export async function getProviderVerifiedEmail(
  account: Account,
  profile: Profile | undefined,
  email: string | null | undefined
): Promise<string | null> {
  if (!email) return null;
  const normalized = normalizeEmail(email);

  if (account.provider === "google") {
    const claims = profile as
      | { email?: string; email_verified?: boolean }
      | undefined;
    return claims?.email_verified === true &&
      normalizeEmail(claims.email ?? "") === normalized
      ? normalized
      : null;
  }

  if (account.provider === "github" && account.access_token) {
    // GitHub's profile does not include a verified flag, so ask for the list.
    try {
      const res = await fetch("https://api.github.com/user/emails", {
        headers: {
          Authorization: `Bearer ${account.access_token}`,
          Accept: "application/vnd.github+json",
        },
      });
      if (!res.ok) return null;
      const emails: { email: string; verified: boolean }[] = await res.json();
      return emails.some(
        (e) => e.verified === true && normalizeEmail(e.email) === normalized
      )
        ? normalized
        : null;
    } catch {
      return null;
    }
  }

  return null;
}
