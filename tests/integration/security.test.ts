import {
  describe,
  it,
  expect,
  beforeAll,
  beforeEach,
  afterAll,
  vi,
  type Mock,
} from "vitest";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";

vi.mock("next-auth", () => ({ getServerSession: vi.fn() }));
vi.mock("@/helpers/sendVerificationEmail", () => ({
  sendVerificationEmail: vi.fn().mockResolvedValue({ success: true, message: "sent" }),
}));

import { getServerSession } from "next-auth";
import UserModel from "@/model/User.model";
import MessageModel from "@/model/Message.model";
import {
  GET as getAccept,
  POST as setAccept,
} from "@/app/api/accept-messages/route";
import { POST as sendMessage } from "@/app/api/send-message/route";
import { POST as signUp } from "@/app/api/sign-up/route";
import { POST as verifyCode } from "@/app/api/verify-code/route";
import { POST as changePassword } from "@/app/api/change-password/route";
import { POST as saveNote } from "@/app/api/message-note/route";
import { POST as blockSender } from "@/app/api/block-sender/route";

const uri = process.env.MONGODB_URI;
const mockedSession = getServerSession as unknown as Mock;

// Values that MongoDB would treat as query operators instead of plain text.
const OPERATORS = [{ $ne: null }, { $gt: "" }, { $regex: ".*" }];

let n = 0;
const uniq = () => `${Date.now().toString(36)}${n++}`;

function postReq(body: unknown) {
  return new Request("http://localhost/api", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      // A fresh address per request keeps the rate limiter out of the way.
      "x-forwarded-for": `sec-test-${uniq()}`,
    },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

const createdUserIds: mongoose.Types.ObjectId[] = [];

async function makeUser(overrides: Record<string, unknown> = {}) {
  const id = uniq();
  const user = await UserModel.create({
    username: `s${id}`,
    email: `${id}@sec.test`,
    password: await bcrypt.hash("password123", 4),
    verifyCode: "123456",
    verifyCodeExpiry: new Date(Date.now() + 3600000),
    isVerified: true,
    ...overrides,
  });
  createdUserIds.push(user._id);
  return user;
}

function signInAs(user: { _id: unknown; username: string }) {
  mockedSession.mockResolvedValue({
    user: { _id: String(user._id), username: user.username },
  });
}

describe.skipIf(!uri)("security (integration)", () => {
  beforeAll(async () => {
    await mongoose.connect(uri as string);
  });
  beforeEach(() => {
    mockedSession.mockReset();
    mockedSession.mockResolvedValue(null);
  });
  afterAll(async () => {
    await MessageModel.deleteMany({ recipient: { $in: createdUserIds } });
    await UserModel.deleteMany({ _id: { $in: createdUserIds } });
    await mongoose.disconnect();
  });

  // --- accept-messages leak --------------------------------------------------
  it("accept-messages returns only the setting, never the user record", async () => {
    const user = await makeUser({ resetPasswordCode: "654321" });
    signInAs(user);
    const res = await setAccept(postReq({ acceptMessages: false }));
    expect(res.status).toBe(200);
    const text = await res.text();
    expect(Object.keys(JSON.parse(text)).sort()).toEqual([
      "isAcceptingMessages",
      "message",
      "success",
    ]);
    expect(JSON.parse(text).isAcceptingMessages).toBe(false);
    for (const secret of [user.password!, "123456", "654321", user.email]) {
      expect(text).not.toContain(secret);
    }
    expect((await UserModel.findById(user._id))!.isAcceptingMessages).toBe(false);

    const read = await getAccept();
    expect((await read.json()).isAcceptingMessages).toBe(false);
  });

  it("accept-messages rejects non-boolean input and signed-out callers", async () => {
    expect((await setAccept(postReq({ acceptMessages: true }))).status).toBe(401);
    const user = await makeUser();
    signInAs(user);
    expect((await setAccept(postReq({ acceptMessages: "false" }))).status).toBe(400);
    expect((await UserModel.findById(user._id))!.isAcceptingMessages).toBe(true);
  });

  // --- operator injection ----------------------------------------------------
  it.each(OPERATORS)("send-message rejects username %j", async (username) => {
    await makeUser(); // a user the operator would match
    const before = await MessageModel.countDocuments();
    const res = await sendMessage(
      postReq({ username, content: "a perfectly normal message" })
    );
    expect(res.status).toBe(400);
    expect(await MessageModel.countDocuments()).toBe(before);
  });

  it("send-message rejects object, too-short and too-long content", async () => {
    const user = await makeUser();
    for (const content of [{ $ne: null }, ["x"], undefined, "short", "a".repeat(301)]) {
      const res = await sendMessage(postReq({ username: user.username, content }));
      expect(res.status).toBe(400);
    }
    expect(await MessageModel.countDocuments({ recipient: user._id })).toBe(0);
  });

  it("send-message answers malformed JSON with 400", async () => {
    expect((await sendMessage(postReq("{not json"))).status).toBe(400);
  });

  it("sign-up cannot overwrite a pending user through an email operator", async () => {
    const victim = await makeUser({ isVerified: false });
    // Aim at exactly this victim, so the query cannot match someone else first.
    for (const email of [{ $eq: victim.email }, { $regex: victim.email }]) {
      const res = await signUp(
        postReq({ username: `evil${uniq()}`, email, password: "attacker1" })
      );
      expect.soft(res.status).toBe(400);
      const after = await UserModel.findById(victim._id);
      expect.soft(after!.username).toBe(victim.username);
      expect.soft(after!.password).toBe(victim.password);
    }
  });

  it("sign-up enforces the username and password rules on the server", async () => {
    const email = `${uniq()}@sec.test`;
    for (const bad of [
      { username: "no spaces!", email, password: "password123" },
      { username: `ok${uniq()}`, email, password: "123" },
      { username: { $ne: null }, email, password: "password123" },
    ]) {
      expect((await signUp(postReq(bad))).status).toBe(400);
    }
    expect(await UserModel.countDocuments({ email })).toBe(0);
  });

  it("verify-code rejects object values", async () => {
    const user = await makeUser({ isVerified: false });
    for (const body of [
      { username: { $ne: null }, code: "123456" },
      { username: user.username, code: { $ne: null } },
    ]) {
      expect((await verifyCode(postReq(body))).status).toBe(400);
    }
    expect((await UserModel.findById(user._id))!.isVerified).toBe(false);
  });

  it("change-password rejects object values", async () => {
    const user = await makeUser();
    signInAs(user);
    for (const body of [
      { currentPassword: { $ne: null }, newPassword: "newpass123" },
      { currentPassword: "password123", newPassword: { length: 9 } },
    ]) {
      expect((await changePassword(postReq(body))).status).toBe(400);
    }
    expect((await UserModel.findById(user._id))!.password).toBe(user.password);
  });

  it("message-note and block-sender reject an operator as messageId", async () => {
    const user = await makeUser();
    const msg = await MessageModel.create({
      recipient: user._id,
      content: "leave me alone",
      senderIpHash: "hash",
    });
    signInAs(user);
    const note = await saveNote(postReq({ messageId: { $ne: null }, note: "x" }));
    expect(note.status).toBe(400);
    const block = await blockSender(postReq({ messageId: { $ne: null } }));
    expect(block.status).toBe(400);
    const after = await MessageModel.findById(msg._id);
    expect(after).toBeTruthy();
    expect(after!.note).toBeFalsy();
  });
});
