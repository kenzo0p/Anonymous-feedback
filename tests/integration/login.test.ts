import {
  describe,
  it,
  expect,
  beforeAll,
  beforeEach,
  afterEach,
  afterAll,
  vi,
} from "vitest";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";

vi.mock("@/helpers/sendVerificationEmail", () => ({
  sendVerificationEmail: vi.fn().mockResolvedValue({ success: true, message: "sent" }),
}));

import UserModel from "@/model/User.model";
import { authOptions } from "@/app/api/auth/[...nextauth]/options";
import { POST as signUp } from "@/app/api/sign-up/route";

const uri = process.env.MONGODB_URI;
const callbacks = authOptions.callbacks!;
type SignInArg = Parameters<NonNullable<typeof callbacks.signIn>>[0];
type JwtArg = Parameters<NonNullable<typeof callbacks.jwt>>[0];
type SessionArg = Parameters<NonNullable<typeof callbacks.session>>[0];

let n = 0;
const uniq = () => `${Date.now().toString(36)}${n++}`;
const newEmail = () => `${uniq()}@login.test`;

const google = (email: string, email_verified: unknown, claimed = email) =>
  callbacks.signIn!({
    user: { id: "g", email },
    account: { provider: "google", type: "oauth", providerAccountId: "g" },
    profile: { email: claimed, email_verified },
  } as unknown as SignInArg);

const github = (email: string) =>
  callbacks.signIn!({
    user: { id: "h", email },
    account: {
      provider: "github",
      type: "oauth",
      providerAccountId: "h",
      access_token: "test-token",
    },
    profile: { email },
  } as unknown as SignInArg);

const fetchMock = vi.fn();
const githubEmails = (emails: unknown, status = 200) =>
  fetchMock.mockResolvedValue(Response.json(emails, { status }));

const credentials = authOptions.providers.find(
  (p) => p.id === "credentials"
) as unknown as {
  options: { authorize: (c: Record<string, string>) => Promise<{ email: string }> };
};

describe.skipIf(!uri)("login (integration)", () => {
  beforeAll(async () => {
    await mongoose.connect(uri as string);
  });
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());
  afterAll(async () => {
    await UserModel.deleteMany({ email: /@login\.test$/i });
    await mongoose.disconnect();
  });

  it("Google: only an email marked verified can sign in", async () => {
    for (const flag of [false, undefined, "true"]) {
      const email = newEmail();
      expect(await google(email, flag)).toBe(false);
      expect(await UserModel.exists({ email })).toBeNull();
    }
    const email = newEmail();
    expect(await google(email, true, newEmail())).toBe(false); // mismatch
    expect(await google(email, true)).toBe(true);
    expect((await UserModel.findOne({ email }))!.isVerified).toBe(true);
  });

  it("GitHub: asks GitHub and refuses an unverified email", async () => {
    const email = newEmail();
    githubEmails([
      { email, primary: true, verified: false },
      { email: newEmail(), verified: true },
    ]);
    expect(await github(email)).toBe(false);
    expect(await UserModel.exists({ email })).toBeNull();
    expect(fetchMock.mock.calls[0][0]).toBe("https://api.github.com/user/emails");

    githubEmails([{ email, primary: true, verified: true }]);
    expect(await github(email)).toBe(true);
  });

  it("GitHub: an unverified email cannot get into an existing account", async () => {
    const email = newEmail();
    await UserModel.create({ username: `v${uniq()}`, email, isVerified: true });
    githubEmails([{ email, primary: true, verified: false }]);
    expect(await github(email)).toBe(false);
  });

  it("GitHub: refuses when the check itself fails", async () => {
    githubEmails({ message: "error" }, 500);
    expect(await github(newEmail())).toBe(false);
    fetchMock.mockRejectedValue(new Error("offline"));
    expect(await github(newEmail())).toBe(false);
  });

  it("removes a password planted before the real owner signed in", async () => {
    const email = newEmail();
    const planted = await UserModel.create({
      username: `p${uniq()}`,
      email,
      password: await bcrypt.hash("attacker1", 4),
      verifyCode: "123456",
      verifyCodeExpiry: new Date(Date.now() + 3600000),
    });
    expect(await google(email, true)).toBe(true);
    const after = await UserModel.findById(planted._id);
    expect(after!.isVerified).toBe(true);
    expect(after!.password).toBeUndefined();
    expect(after!.verifyCode).toBeUndefined();
    await expect(
      credentials.options.authorize({ identifier: email, password: "attacker1" })
    ).rejects.toThrow(/social sign-in/);
  });

  it("keeps the password of an account that was already verified", async () => {
    const email = newEmail();
    const password = await bcrypt.hash("password123", 4);
    await UserModel.create({ username: `k${uniq()}`, email, password, isVerified: true });
    expect(await google(email, true)).toBe(true);
    expect((await UserModel.findOne({ email }))!.password).toBe(password);
  });

  it("never makes a second account for different capital letters", async () => {
    const id = uniq();
    const older = await UserModel.create({
      username: `o${id}`,
      email: `Older.${id}@Login.test`, // saved before emails were lowercased
      password: await bcrypt.hash("password123", 4),
      isVerified: true,
    });
    expect(await google(`older.${id}@login.test`, true)).toBe(true);
    const res = await signUp(
      new Request("http://localhost/api", {
        method: "POST",
        headers: { "x-forwarded-for": `login-${id}` },
        body: JSON.stringify({
          username: `x${id}`,
          email: `OLDER.${id}@login.test`,
          password: "password123",
        }),
      })
    );
    expect(res.status).toBe(400);
    const pattern = new RegExp(`^older\\.${id}@`, "i");
    expect(await UserModel.countDocuments({ email: pattern })).toBe(1);

    const user = await credentials.options.authorize({
      identifier: `older.${id}@LOGIN.test`,
      password: "password123",
    });
    expect(user.email).toBe(older.email);
  });

  it("saves new sign-ups in lowercase", async () => {
    const id = uniq();
    const res = await signUp(
      new Request("http://localhost/api", {
        method: "POST",
        headers: { "x-forwarded-for": `login-${id}` },
        body: JSON.stringify({
          username: `n${id}`,
          email: `New.${id}@LOGIN.test`,
          password: "password123",
        }),
      })
    );
    expect(res.status).toBe(201);
    expect(await UserModel.exists({ email: `new.${id}@login.test` })).toBeTruthy();
  });

  it("records in the session how the email was proved", async () => {
    const email = newEmail();
    await google(email, true);
    for (const [provider, expected] of [
      ["google", "google"],
      ["github", "github"],
      ["credentials", "email"],
    ]) {
      const token = await callbacks.jwt!({
        token: {},
        user: { id: "1", email },
        account: { provider },
      } as unknown as JwtArg);
      const session = await callbacks.session!({
        session: { user: {} },
        token,
      } as unknown as SessionArg);
      expect((session.user as { verifiedVia?: string }).verifiedVia).toBe(expected);
    }
    // The browser cannot upgrade itself through a session update.
    const token = await callbacks.jwt!({
      token: {},
      trigger: "update",
      session: { verifiedVia: "google" },
    } as unknown as JwtArg);
    expect(token.verifiedVia).toBeUndefined();
  });
});
