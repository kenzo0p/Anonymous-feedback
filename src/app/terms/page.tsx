import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Terms of Service · Whistr",
  description: "The terms that govern your use of Whistr.",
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

export default function TermsPage() {
  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-16 sm:px-6">
      <span className="eyebrow">Legal</span>
      <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">
        Terms of Service
      </h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Last updated: July 2026
      </p>

      <div className="mt-8 space-y-6 text-sm leading-relaxed text-muted-foreground">
        <p className="rounded-md border border-border bg-muted/40 p-3 text-xs">
          This is a starting-point template, not legal advice. Have it reviewed
          by a qualified professional before you rely on it.
        </p>

        <Section title="1. Acceptance">
          <p>
            By creating an account or using Whistr, you agree to these terms. If
            you do not agree, please do not use the service.
          </p>
        </Section>

        <Section title="2. Eligibility">
          <p>
            You must be old enough to form a binding contract in your
            jurisdiction and provide accurate account information.
          </p>
        </Section>

        <Section title="3. Acceptable use">
          <p>You agree not to use Whistr to:</p>
          <ul className="list-disc space-y-1 pl-5">
            <li>harass, threaten, or abuse others;</li>
            <li>send unlawful, hateful, or infringing content;</li>
            <li>spam, phish, or distribute malware;</li>
            <li>attempt to de-anonymize senders or circumvent safeguards.</li>
          </ul>
        </Section>

        <Section title="4. Anonymous messages">
          <p>
            Messages are delivered without identifying the sender, but you are
            responsible for the content you send. Recipients can block senders,
            and abusive activity may be rate-limited or filtered. We may remove
            content or suspend accounts that violate these terms.
          </p>
        </Section>

        <Section title="5. Your account">
          <p>
            You are responsible for keeping your credentials secure and for
            activity under your account. You may delete your account at any time.
          </p>
        </Section>

        <Section title="6. Disclaimer">
          <p>
            The service is provided &ldquo;as is,&rdquo; without warranties of
            any kind. We do not guarantee uninterrupted or error-free operation.
          </p>
        </Section>

        <Section title="7. Limitation of liability">
          <p>
            To the fullest extent permitted by law, we are not liable for
            indirect or consequential damages arising from your use of the
            service.
          </p>
        </Section>

        <Section title="8. Changes">
          <p>
            We may update these terms; continued use after changes means you
            accept them.
          </p>
        </Section>
      </div>

      <p className="mt-10 text-sm text-muted-foreground">
        See also our{" "}
        <Link
          href="/privacy"
          className="font-medium text-foreground underline underline-offset-4 hover:text-brand"
        >
          Privacy Policy
        </Link>
        .
      </p>
    </div>
  );
}
