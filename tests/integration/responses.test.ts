import {
  describe,
  it,
  expect,
  beforeAll,
  beforeEach,
  afterAll,
  afterEach,
  vi,
  type Mock,
} from "vitest";
import { constants, createPublicKey, randomBytes, verify } from "crypto";
import mongoose from "mongoose";

vi.mock("next-auth", () => ({ getServerSession: vi.fn() }));

import { getServerSession } from "next-auth";
import UserModel from "@/model/User.model";
import SurveyModel from "@/model/Survey.model";
import SurveyResponseModel from "@/model/SurveyResponse.model";
import { POST as create } from "@/app/api/surveys/route";
import { GET as ownerRead } from "@/app/api/surveys/[id]/route";
import { POST as open } from "@/app/api/surveys/[id]/open/route";
import { POST as close } from "@/app/api/surveys/[id]/close/route";
import { GET as participate } from "@/app/api/surveys/[id]/participate/route";
import { GET as getKey } from "@/app/api/surveys/[id]/key/route";
import { POST as sign } from "@/app/api/surveys/[id]/sign/route";
import { POST as submit } from "@/app/api/surveys/[id]/responses/route";
import { DELETE as deleteAccount } from "@/app/api/delete-account/route";
import {
  createBlindedToken,
  fromBase64Url,
  toBase64Url,
  unblindSignature,
} from "@/lib/blindToken";
import { signBlinded } from "@/lib/surveyKeys";
import {
  getSignedToken,
  loadProgress,
  saveProgress,
  sendAnswers,
  type Progress,
} from "@/lib/surveyClient";

const uri = process.env.MONGODB_URI;
const mockedSession = getServerSession as unknown as Mock;

let n = 0;
const uniq = () => `${Date.now().toString(36)}${n++}`;
const createdUserIds: mongoose.Types.ObjectId[] = [];
const createdSurveyIds: string[] = [];

type TestUser = { _id: mongoose.Types.ObjectId; email: string };

async function makeUser(): Promise<TestUser> {
  const id = uniq();
  const user = await UserModel.create({
    username: `r${id}`,
    email: `${id}@response.test`,
    isVerified: true,
  });
  const _id = user._id as mongoose.Types.ObjectId;
  createdUserIds.push(_id);
  return { _id, email: user.email };
}

function signInAs(user: TestUser | null, verifiedVia = "email") {
  mockedSession.mockResolvedValue(
    user && { user: { _id: String(user._id), verifiedVia } }
  );
}

// Each test uses its own address, so they do not share a rate limit.
let ip = "10.0.0.1";
const req = (body?: unknown, headers: Record<string, string> = {}) =>
  new Request("http://localhost/api", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-forwarded-for": ip,
      ...headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
const at = (id: string) => ({ params: Promise.resolve({ id }) });

/** An open survey with one rating (q1) and one text question (q2). */
async function openSurvey(people: TestUser[], owner?: TestUser) {
  signInAs(owner ?? (await makeUser()));
  const fillers = Array.from(
    { length: Math.max(0, 5 - people.length) },
    () => `f${uniq()}@response.test`
  );
  const res = await create(
    req({
      title: "Course feedback",
      questions: [
        { type: "rating", text: "How clear were the lectures?" },
        { type: "text", text: "What should change?" },
      ],
      closesAt: new Date(Date.now() + 3_600_000).toISOString(),
      allowedEmails: [...people.map((p) => p.email), ...fillers],
    })
  );
  const id: string = (await res.json()).survey.id;
  createdSurveyIds.push(id);
  expect((await open(req(), at(id))).status).toBe(200);
  return id;
}

const publicKeyOf = async (id: string): Promise<string> =>
  (await (await getKey(req(), at(id))).json()).publicKey;

type Signed = { token: string; signature: string };

async function getToken(id: string, person: TestUser): Promise<Signed> {
  const publicKey = await publicKeyOf(id);
  const blinded = await createBlindedToken(publicKey);
  signInAs(person);
  const res = await sign(req({ blinded: blinded.blinded }), at(id));
  expect(res.status).toBe(200);
  const { blindSignature } = await res.json();
  return {
    token: blinded.token,
    signature: await unblindSignature(publicKey, blinded, blindSignature),
  };
}

const ANSWERS = { q1: 4, q2: "More examples, please." };
const send = (
  id: string,
  { token, signature }: Signed,
  answers: unknown = ANSWERS
) => submit(req({ token, signature, answers }), at(id));
const countFor = (id: string) =>
  SurveyResponseModel.countDocuments({ survey: id });

describe.skipIf(!uri)("anonymous responses (integration)", () => {
  beforeAll(async () => {
    await mongoose.connect(uri as string);
  });
  beforeEach(() => {
    ip = `10.1.${n % 250}.${Math.floor(Math.random() * 250)}`;
    mockedSession.mockReset();
    mockedSession.mockResolvedValue(null);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });
  afterAll(async () => {
    await SurveyResponseModel.deleteMany({ survey: { $in: createdSurveyIds } });
    await SurveyModel.deleteMany({ owner: { $in: createdUserIds } });
    await UserModel.deleteMany({ _id: { $in: createdUserIds } });
    await mongoose.disconnect();
  });

  // --- the happy path --------------------------------------------------------
  it("accepts one valid response without looking at who is signed in", async () => {
    const person = await makeUser();
    const id = await openSurvey([person]);
    const signed = await getToken(id, person);

    mockedSession.mockClear();
    expect((await send(id, signed)).status).toBe(201);
    expect(mockedSession).not.toHaveBeenCalled();
    expect(await countFor(id)).toBe(1);
  });

  it("stores only the survey, the answers and a random id", async () => {
    const person = await makeUser();
    const id = await openSurvey([person]);
    const signed = await getToken(id, person);
    await send(id, signed);

    // Read with the raw driver, so no Mongoose setting can hide a field.
    const raw = await SurveyResponseModel.collection
      .find({ survey: new mongoose.Types.ObjectId(id) })
      .toArray();
    expect(raw).toHaveLength(1);
    expect(Object.keys(raw[0]).sort()).toEqual(["_id", "answers", "survey"]);
    expect(raw[0].answers).toEqual([
      { questionId: "q1", value: 4 },
      { questionId: "q2", value: "More examples, please." },
    ]);
    expect(raw[0]._id).toMatch(/^[\w-]{43}$/); // a SHA-256 hash, not an ObjectId
    const text = JSON.stringify(raw);
    for (const secret of [person.email, String(person._id), ip, signed.token]) {
      expect(text).not.toContain(secret);
    }
  });

  it("saves no time when a person is issued, and nothing the submitter sends", async () => {
    const person = await makeUser();
    const id = await openSurvey([person]);
    const before = await SurveyModel.findById(id);
    const publicKey = await publicKeyOf(id);
    const blinded = await createBlindedToken(publicKey);
    signInAs(person);
    const res = await sign(req({ blinded: blinded.blinded }), at(id));
    const { blindSignature } = await res.json();
    const signature = await unblindSignature(publicKey, blinded, blindSignature);

    const after = await SurveyModel.findById(id);
    expect(after!.updatedAt).toEqual(before!.updatedAt);
    // The two halves of the flow have no value in common.
    expect(blinded.blinded).not.toBe(blinded.token);
    expect(signature).not.toBe(blindSignature);
    const saved = JSON.stringify(after);
    expect(saved).not.toContain(blinded.token);
    expect(saved).not.toContain(signature);
  });

  it("makes signatures that Node's own crypto also accepts", async () => {
    const person = await makeUser();
    const id = await openSurvey([person]);
    const { token, signature } = await getToken(id, person);
    const key = createPublicKey({
      key: Buffer.from(await publicKeyOf(id), "base64url"),
      format: "der",
      type: "spki",
    });
    const check = (data: Buffer) =>
      verify(
        "sha384",
        data,
        { key, padding: constants.RSA_PKCS1_PSS_PADDING, saltLength: 48 },
        Buffer.from(signature, "base64url")
      );
    expect(check(Buffer.from(token, "base64url"))).toBe(true);
    expect(check(randomBytes(64))).toBe(false);
  });

  // --- signing: one token per person -----------------------------------------
  it("refuses a second token, but repeats the same request safely", async () => {
    const person = await makeUser();
    const id = await openSurvey([person]);
    const publicKey = await publicKeyOf(id);
    const first = await createBlindedToken(publicKey);
    const second = await createBlindedToken(publicKey);
    signInAs(person);

    const a = await sign(req({ blinded: first.blinded }), at(id));
    const b = await sign(req({ blinded: first.blinded }), at(id));
    expect([a.status, b.status]).toEqual([200, 200]);
    expect(await b.json()).toEqual(await a.json());

    const other = await sign(req({ blinded: second.blinded }), at(id));
    expect(other.status).toBe(409);
    expect(await other.json()).not.toHaveProperty("blindSignature");
  });

  it("signs only one of many different requests sent together", async () => {
    const person = await makeUser();
    const id = await openSurvey([person]);
    const publicKey = await publicKeyOf(id);
    const tokens = await Promise.all(
      Array.from({ length: 10 }, () => createBlindedToken(publicKey))
    );
    signInAs(person);
    const statuses = await Promise.all(
      tokens.map(async (t) => (await sign(req({ blinded: t.blinded }), at(id))).status)
    );
    expect(statuses.filter((s) => s === 200)).toHaveLength(1);
    expect(statuses.filter((s) => s === 409)).toHaveLength(9);
  });

  it("limits signing requests per person", async () => {
    const person = await makeUser();
    const id = await openSurvey([person]);
    signInAs(person);
    const statuses = [];
    for (let i = 0; i < 11; i++) {
      statuses.push((await sign(req({ blinded: "bad" }), at(id))).status);
    }
    expect(statuses).toEqual([...Array(10).fill(400), 429]);
  });

  it("signs nothing for people who should not take part", async () => {
    const person = await makeUser();
    const id = await openSurvey([person]);
    const { blinded } = await createBlindedToken(await publicKeyOf(id));
    const status = async (user: TestUser | null, via?: string) => {
      signInAs(user, via);
      return (await sign(req({ blinded }), at(id))).status;
    };
    expect(await status(await makeUser())).toBe(404); // not on the list
    expect(await status(null)).toBe(401);
    expect(await status(person, "github")).toBe(403);
    const saved = await SurveyModel.findById(id);
    expect(saved!.participants.some((p) => p.issuedFor)).toBe(false);
    expect(await status(person)).toBe(200);
  });

  it("does not use up someone's turn on a request that cannot be signed", async () => {
    const person = await makeUser();
    const id = await openSurvey([person]);
    signInAs(person);
    const bad = [
      toBase64Url(new Uint8Array(256)), // zero
      toBase64Url(new Uint8Array(256).fill(255)), // larger than the modulus
      toBase64Url(new Uint8Array(255).fill(1)), // too short
      { $ne: null },
    ];
    for (const blinded of bad) {
      expect((await sign(req({ blinded }), at(id))).status).toBe(400);
    }
    await getToken(id, person); // still works
  });

  // --- submitting ------------------------------------------------------------
  it("refuses a reused token and keeps the first answers", async () => {
    const person = await makeUser();
    const id = await openSurvey([person]);
    const signed = await getToken(id, person);
    expect((await send(id, signed)).status).toBe(201);
    expect((await send(id, signed, { q1: 1 })).status).toBe(409);
    const saved = await SurveyResponseModel.find({ survey: id });
    expect(saved).toHaveLength(1);
    expect(saved[0].answers[0].value).toBe(4);
  });

  it("accepts exactly 1 of 20 parallel requests using one token", async () => {
    const person = await makeUser();
    const id = await openSurvey([person]);
    const signed = await getToken(id, person);
    const statuses = await Promise.all(
      Array.from({ length: 20 }, async () => (await send(id, signed)).status)
    );
    expect(statuses.filter((s) => s === 201)).toHaveLength(1);
    expect(statuses.filter((s) => s === 409)).toHaveLength(19);
    expect(await countFor(id)).toBe(1);
  });

  it("refuses forged signatures and changed tokens", async () => {
    const person = await makeUser();
    const id = await openSurvey([person]);
    const good = await getToken(id, person);
    const flip = (text: string) => {
      const bytes = fromBase64Url(text);
      bytes[bytes.length - 1] ^= 1;
      return toBase64Url(bytes);
    };
    const random = (size: number) => randomBytes(size).toString("base64url");
    for (const forged of [
      { token: random(64), signature: random(256) },
      { ...good, signature: flip(good.signature) },
      { ...good, token: flip(good.token) },
      { ...good, token: random(64) },
    ]) {
      expect((await send(id, forged)).status).toBe(403);
    }
    expect(await countFor(id)).toBe(0);
  });

  it("refuses a token from another survey", async () => {
    const person = await makeUser();
    const first = await openSurvey([person]);
    const second = await openSurvey([person]);
    const signed = await getToken(first, person);
    expect((await send(second, signed)).status).toBe(403);
    expect(await countFor(second)).toBe(0);
    expect((await send(first, signed)).status).toBe(201);
  });

  it.each([
    ["closed by its owner", { status: "closed" }],
    ["past its closing time", { closesAt: new Date(Date.now() - 1) }],
  ])("neither signs nor accepts when %s", async (_name, change) => {
    const person = await makeUser();
    const late = await makeUser();
    const id = await openSurvey([person, late]);
    const signed = await getToken(id, person);
    const { blinded } = await createBlindedToken(await publicKeyOf(id));
    await SurveyModel.updateOne({ _id: id }, change);

    expect((await send(id, signed)).status).toBe(403);
    signInAs(late);
    expect((await sign(req({ blinded }), at(id))).status).toBe(404);
    expect((await getKey(req(), at(id))).status).toBe(404);
    expect(await countFor(id)).toBe(0);
  });

  it("refuses bad answers without spending the token", async () => {
    const person = await makeUser();
    const id = await openSurvey([person]);
    const signed = await getToken(id, person);
    for (const answers of [
      {},
      { q2: "The rating is missing" },
      { q1: 6 },
      { q1: 2.5 },
      { q1: "4" },
      { q1: 4, q9: "Unknown question" },
      { q1: 4, q2: "x".repeat(1001) },
      { q1: 4, q2: { $ne: null } },
      { q1: 4, q2: "Best CASINO in town" }, // content filter
    ]) {
      expect((await send(id, signed, answers)).status).toBe(400);
    }
    expect(await countFor(id)).toBe(0);
    expect((await send(id, signed)).status).toBe(201);
  });

  it("refuses cookies and any extra field that could identify someone", async () => {
    const person = await makeUser();
    const id = await openSurvey([person]);
    const body = { ...(await getToken(id, person)), answers: ANSWERS };
    const withCookie = req(body, { cookie: "next-auth.session-token=x" });
    expect((await submit(withCookie, at(id))).status).toBe(400);
    const withEmail = req({ ...body, email: person.email });
    expect((await submit(withEmail, at(id))).status).toBe(400);
    expect(await countFor(id)).toBe(0);
  });

  it("limits submissions from one address", async () => {
    const id = await openSurvey([]);
    const bad = () => submit(req({}), at(id));
    for (let i = 0; i < 60; i++) expect((await bad()).status).toBe(400);
    expect((await bad()).status).toBe(429);
  });

  it("logs nothing about the response when saving fails", async () => {
    const person = await makeUser();
    const id = await openSurvey([person]);
    const signed = await getToken(id, person);
    const logs = ["log", "warn", "error"].map((level) =>
      vi.spyOn(console, level as "log").mockImplementation(() => {})
    );
    vi.spyOn(SurveyResponseModel, "create").mockRejectedValueOnce(
      new Error(`failed: ${ANSWERS.q2} ${signed.token}`)
    );
    expect((await send(id, signed)).status).toBe(500);
    const output = JSON.stringify(logs.map((l) => l.mock.calls));
    expect(output).toContain("Saving a survey response failed");
    for (const secret of [ANSWERS.q2, signed.token, ip]) {
      expect(output).not.toContain(secret);
    }
  });

  // --- keys ------------------------------------------------------------------
  it("encrypts private keys and never shows them", async () => {
    const owner = await makeUser();
    const person = await makeUser();
    const id = await openSurvey([person], owner);
    const { encryptedPrivateKey } = (await SurveyModel.findById(id).select(
      "+encryptedPrivateKey"
    ))!;
    expect(encryptedPrivateKey).toBeTruthy();
    // A readable PKCS#8 key starts with these bytes; the encrypted one must not.
    const stored = Buffer.from(encryptedPrivateKey!, "base64url");
    expect(stored.includes(Buffer.from("06092a864886f70d010101", "hex"))).toBe(false);
    expect((await SurveyModel.findById(id))!.encryptedPrivateKey).toBeUndefined();

    signInAs(person);
    await sign(
      req(await createBlindedToken(await publicKeyOf(id)).then((t) => ({ blinded: t.blinded }))),
      at(id)
    );
    const seen = [
      await (await participate(req(), at(id))).text(),
      await (await getKey(req(), at(id))).text(),
    ];
    signInAs(owner);
    seen.push(await (await ownerRead(req(), at(id))).text());
    seen.push(await (await close(req(), at(id))).text());
    for (const text of seen) {
      expect(text).not.toContain(encryptedPrivateKey);
      expect(text).not.toContain("issuedFor"); // nor who has started
    }
  });

  it("cannot use a private key copied into another survey, or a changed one", async () => {
    const first = await openSurvey([]);
    const second = await openSurvey([]);
    const { encryptedPrivateKey } = (await SurveyModel.findById(first).select(
      "+encryptedPrivateKey"
    ))!;
    const { blinded } = await createBlindedToken(await publicKeyOf(first));
    await expect(signBlinded(first, encryptedPrivateKey!, blinded)).resolves.toBeTruthy();
    await expect(signBlinded(second, encryptedPrivateKey!, blinded)).rejects.toThrow();

    const changed = Buffer.from(encryptedPrivateKey!, "base64url");
    changed[changed.length - 1] ^= 1;
    await expect(
      signBlinded(first, changed.toString("base64url"), blinded)
    ).rejects.toThrow();
  });

  it("gives every survey its own key", async () => {
    const keys = [];
    for (let i = 0; i < 2; i++) keys.push(await publicKeyOf(await openSurvey([])));
    expect(keys[0]).not.toBe(keys[1]);
  });

  it("deletes the responses when the owner deletes their account", async () => {
    const owner = await makeUser();
    const person = await makeUser();
    const id = await openSurvey([person], owner);
    await send(id, await getToken(id, person));
    expect(await countFor(id)).toBe(1);
    signInAs(owner);
    expect((await deleteAccount(req({}))).status).toBe(200);
    expect(await countFor(id)).toBe(0);
  });

  // --- the browser code, talking to the real routes ----------------------------
  describe("in the browser", () => {
    type Sent = { path: string; init: RequestInit };
    let sent: Sent[];
    let loseReply: string | null;

    beforeEach(() => {
      sent = [];
      loseReply = null;
      const store = new Map<string, string>();
      vi.stubGlobal("localStorage", {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => void store.set(k, v),
        removeItem: (k: string) => void store.delete(k),
      });
      vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
        const [, id, path] = /surveys\/(\w+)\/(\w+)$/.exec(url)!;
        sent.push({ path, init });
        const route = { key: getKey, sign, responses: submit }[path]!;
        const res = await route(
          new Request(`http://localhost${url}`, {
            method: init.method,
            headers: init.headers,
            body: init.body,
          }),
          at(id)
        );
        if (loseReply === path) {
          loseReply = null;
          throw new TypeError("network error");
        }
        return res;
      });
    });

    const ready = (p: Progress) => p as Extract<Progress, { step: "ready" }>;

    it("sends the login only when asking for a signature", async () => {
      const person = await makeUser();
      const id = await openSurvey([person]);
      signInAs(person);
      const progress = ready(await getSignedToken(id, "me"));
      await sendAnswers(id, { ...progress, answers: ANSWERS });

      expect(sent.map((s) => [s.path, s.init.credentials])).toEqual([
        ["key", "omit"],
        ["sign", undefined], // the browser default: include the login cookie
        ["responses", "omit"],
      ]);
      expect(sent[1].init.body).not.toContain(progress.token);
      expect(await countFor(id)).toBe(1);
    });

    it("recovers when the signing reply is lost", async () => {
      const person = await makeUser();
      const id = await openSurvey([person]);
      signInAs(person);
      loseReply = "sign";
      await expect(getSignedToken(id, "me")).rejects.toThrow();
      expect(loadProgress(id, "me")?.step).toBe("signing");
      const progress = ready(await getSignedToken(id, "me"));
      expect((await send(id, progress)).status).toBe(201);
    });

    it("recovers when the submission reply is lost", async () => {
      const person = await makeUser();
      const id = await openSurvey([person]);
      signInAs(person);
      const progress = { ...ready(await getSignedToken(id, "me")), answers: ANSWERS };
      loseReply = "responses";
      await expect(sendAnswers(id, progress)).rejects.toThrow();
      await expect(sendAnswers(id, progress)).resolves.toBeUndefined();
      expect(await countFor(id)).toBe(1);
    });

    it("explains when the survey was started in another browser", async () => {
      const person = await makeUser();
      const id = await openSurvey([person]);
      await getToken(id, person);
      await expect(getSignedToken(id, "me")).rejects.toThrow(/another browser/);
      expect(loadProgress(id, "me")).toBeNull();
    });

    it("keeps two people on one computer apart", async () => {
      saveProgress("survey", "first", { step: "sent" });
      expect(loadProgress("survey", "second")).toBeNull();
    });
  });
});
