/**
 * Remove personal details we can recognise. This is not perfect: a name that
 * is not in the email list and has no title in front of it stays in the text.
 */

// Common words in shared mailboxes. Removing them would only damage the text.
const NOT_NAMES = new Set([
  "admin", "class", "college", "contact", "course", "hello", "info", "mail",
  "office", "school", "staff", "student", "support", "teacher", "team", "test",
  "user",
]);

/** Likely names from email addresses: asha.rao21@x.edu gives asha and rao. */
export function namesFromEmails(emails: string[]): string[] {
  const parts = emails.flatMap((email) =>
    email.split("@")[0].normalize("NFKC").toLowerCase().split(/[^\p{L}]+/u)
  );
  return [...new Set(parts)].filter(
    (part) => part.length >= 3 && !NOT_NAMES.has(part)
  );
}

const EMAIL = /[\p{L}\p{N}._%+-]+@[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)+/gu;
const LINK = /\b(?:https?:\/\/|www\.)\S+/giu;
const NUMBER = /\+?\(?\p{Nd}[\p{Nd}\s().\-/]{6,}\p{Nd}/gu;
const TITLED =
  /(?<!\p{L})(?:Mrs|Mr|Ms|Miss|Dr|Prof|Professor|Sir|Madam)\.?\s+\p{Lu}[\p{L}'’-]*(?:\s+\p{Lu}[\p{L}'’-]+)?/gu;

export function redact(text: string, names: string[]): string {
  let clean = text
    // One form for look-alike characters, and no invisible ones inside words.
    .normalize("NFKC")
    .replace(/[\u200B-\u200D\u2060\uFEFF\u00AD]/g, "")
    .replace(EMAIL, "[email removed]")
    .replace(LINK, "[link removed]")
    .replace(NUMBER, (match) =>
      match.replace(/\P{Nd}/gu, "").length >= 8 ? "[number removed]" : match
    )
    .replace(TITLED, "[name removed]");
  if (names.length > 0) {
    // The names contain only letters, so they are safe inside a pattern.
    const known = new RegExp(`(?<!\\p{L})(?:${names.join("|")})(?!\\p{L})`, "giu");
    clean = clean.replace(known, "[name removed]");
  }
  return clean;
}
