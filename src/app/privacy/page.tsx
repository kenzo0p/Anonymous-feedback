import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Privacy Policy · Whistr",
  description: "How Whistr collects, uses, and protects your data.",
};

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-2">
      <h2 className="text-base font-semibold text-foreground">{title}</h2>
      {children}
    </section>
  );
}

export default function PrivacyPage() {
  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-16 sm:px-6">
      <span className="eyebrow">Legal</span>
      <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">
        Privacy Policy
      </h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Last updated: July 2026
      </p>

      <div className="mt-8 space-y-6 text-sm leading-relaxed text-muted-foreground">
        <p className="rounded-md border border-border bg-muted/40 p-3 text-xs">
          This is a starting-point template, not legal advice. Have it reviewed
          by a qualified professional before you rely on it.
        </p>

        <Section title="1. Information we collect">
          <p>
            <strong className="text-foreground">Account data</strong> — your
            email address, username, and a hashed (never plaintext) password.
            OAuth sign-ins share the email and name from your provider.
          </p>
          <p>
            <strong className="text-foreground">Messages</strong> — the
            anonymous messages you receive, and any private notes you add to
            them.
          </p>
          <p>
            <strong className="text-foreground">Surveys</strong> — the title,
            questions and list of invited email addresses a survey owner enters.
            We record which invited people started a survey, but answers are
            saved without a name, email, IP address or time. Because we
            can&apos;t tell whose answers are whose, we can&apos;t find or delete one
            person&apos;s response. The owner sees results only after the survey has
            closed with at least 5 responses. They are deleted when the survey owner deletes
            their account.
          </p>
          <p>
            <strong className="text-foreground">Sender signals</strong> — a
            salted, one-way hash of a sender&apos;s IP address so recipients can
            block abusive senders. Message records never contain the raw IP
            address, but this is not full anonymity: someone holding our secret
            salt could work out which address made a hash. Our rate limiter
            also holds the raw address for a short time to stop spam.
          </p>
        </Section>

        <Section title="2. How we use your data">
          <p>
            To operate the service — deliver messages, authenticate you, send
            verification, password-reset, and (optional) digest emails, and
            prevent abuse through rate limiting and content filtering.
          </p>
        </Section>

        <Section title="3. Service providers">
          <p>
            We rely on third parties acting as data processors: a MongoDB host
            (database), Resend (transactional email), OpenAI (message
            suggestions and survey summaries), and optionally Upstash (rate limiting). Each processes
            only what is needed to provide their function. When a survey owner
            asks for a summary, we send the text answers to OpenAI after
            removing emails, phone numbers and names we recognise. Some personal
            details can be missed. OpenAI says it keeps this data for up to 30
            days by default and does not use it for training.
          </p>
        </Section>

        <Section title="4. Cookies">
          <p>
            We use a single authentication session cookie to keep you signed in.
            We do not use advertising or third-party tracking cookies.
          </p>
        </Section>

        <Section title="5. Retention & deletion">
          <p>
            Deleting your account permanently removes your profile and every
            message you have received. You can disable digest emails at any time
            in settings.
          </p>
        </Section>

        <Section title="6. Your rights">
          <p>
            You can access and update your data in settings, export your
            messages, and delete your account. For any request, contact us.
          </p>
        </Section>

        <Section title="7. Contact">
          <p>Questions about this policy? Reach out to the site operator.</p>
        </Section>
      </div>

      <p className="mt-10 text-sm text-muted-foreground">
        See also our{" "}
        <Link
          href="/terms"
          className="font-medium text-foreground underline underline-offset-4 hover:text-brand"
        >
          Terms of Service
        </Link>
        .
      </p>
    </div>
  );
}
