import type { ReactElement } from "react";
import { Resend } from "resend";

export const resend = new Resend(process.env.RESEND_API_KEY);

/**
 * Send one email, or throw. Resend returns errors instead of throwing them, so
 * without this check a refused email would look like a sent one.
 *
 * The default sender is Resend's test address, which only delivers to your own
 * Resend account. Set EMAIL_FROM to an address on a domain you have verified.
 */
export async function sendEmail(message: {
  to: string;
  subject: string;
  react: ReactElement;
}): Promise<void> {
  const { error } = await resend.emails.send({
    from: process.env.EMAIL_FROM || "onboarding@resend.dev",
    ...message,
  });
  if (error) throw new Error(`Resend refused the email: ${error.name}`);
}
