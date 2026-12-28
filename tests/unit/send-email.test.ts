import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { send } = vi.hoisted(() => ({ send: vi.fn() }));
vi.mock("resend", () => ({
  Resend: class {
    emails = { send };
  },
}));

// The template is JSX, which this test runner does not compile. It is not what
// is being tested here.
vi.mock("../../emails/VerificationEmail", () => ({ default: () => null }));

import { sendVerificationEmail } from "@/helpers/sendVerificationEmail";

const sendCode = () => sendVerificationEmail("a@example.com", "asha", "123456");

describe("sending email", () => {
  beforeEach(() => send.mockReset().mockResolvedValue({ data: { id: "1" }, error: null }));
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("uses EMAIL_FROM as the sender", async () => {
    vi.stubEnv("EMAIL_FROM", "Whistr <hello@whistr.test>");
    expect((await sendCode()).success).toBe(true);
    expect(send.mock.calls[0][0]).toMatchObject({
      from: "Whistr <hello@whistr.test>",
      to: "a@example.com",
    });
  });

  it("falls back to Resend's test address", async () => {
    vi.stubEnv("EMAIL_FROM", "");
    await sendCode();
    expect(send.mock.calls[0][0].from).toBe("onboarding@resend.dev");
  });

  it("reports a refused email as failed", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    send.mockResolvedValue({
      data: null,
      error: { name: "validation_error", message: "Verify a domain" },
    });
    expect((await sendCode()).success).toBe(false);
  });
});
