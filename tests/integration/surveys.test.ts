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

vi.mock("next-auth", () => ({ getServerSession: vi.fn() }));

import { getServerSession } from "next-auth";
import UserModel from "@/model/User.model";
import SurveyModel from "@/model/Survey.model";
import { GET as list, POST as create } from "@/app/api/surveys/route";
import {
  GET as read,
  PATCH as edit,
  DELETE as remove,
} from "@/app/api/surveys/[id]/route";
import { POST as open } from "@/app/api/surveys/[id]/open/route";
import { POST as close } from "@/app/api/surveys/[id]/close/route";
import { GET as participate } from "@/app/api/surveys/[id]/participate/route";
import { DELETE as deleteAccount } from "@/app/api/delete-account/route";

const uri = process.env.MONGODB_URI;
const mockedSession = getServerSession as unknown as Mock;

let n = 0;
const uniq = () => `${Date.now().toString(36)}${n++}`;
const DAY = 24 * 60 * 60 * 1000;
const createdUserIds: mongoose.Types.ObjectId[] = [];

type TestUser = { _id: mongoose.Types.ObjectId; email: string };

async function makeUser(overrides: Record<string, unknown> = {}): Promise<TestUser> {
  const id = uniq();
  const user = await UserModel.create({
    username: `v${id}`,
    email: `${id}@survey.test`,
    isVerified: true,
    ...overrides,
  });
  const _id = user._id as mongoose.Types.ObjectId;
  createdUserIds.push(_id);
  return { _id, email: user.email };
}

function signInAs(user: TestUser | null, verifiedVia: string | undefined = "email") {
  mockedSession.mockResolvedValue(
    user && { user: { _id: String(user._id), verifiedVia } }
  );
}

const req = (body?: unknown) =>
  new Request("http://localhost/api", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
const at = (id: string) => ({ params: Promise.resolve({ id }) });

const emails = (count: number) =>
  Array.from({ length: count }, () => `p${uniq()}@survey.test`);

function draft(overrides: Record<string, unknown> = {}) {
  return {
    title: "Course feedback",
    questions: [
      { type: "rating", text: "How clear were the lectures?" },
      { type: "text", text: "What should change?" },
    ],
    closesAt: new Date(Date.now() + DAY).toISOString(),
    allowedEmails: emails(5),
    ...overrides,
  };
}

async function createDraft(owner: TestUser, overrides = {}): Promise<string> {
  signInAs(owner);
  const res = await create(req(draft(overrides)));
  expect(res.status).toBe(201);
  return (await res.json()).survey.id;
}

async function createOpen(owner: TestUser, overrides = {}): Promise<string> {
  const id = await createDraft(owner, overrides);
  expect((await open(req(), at(id))).status).toBe(200);
  return id;
}

describe.skipIf(!uri)("surveys (integration)", () => {
  beforeAll(async () => {
    await mongoose.connect(uri as string);
  });
  beforeEach(() => {
    mockedSession.mockReset();
    mockedSession.mockResolvedValue(null);
  });
  afterAll(async () => {
    await SurveyModel.deleteMany({ owner: { $in: createdUserIds } });
    await UserModel.deleteMany({ _id: { $in: createdUserIds } });
    await mongoose.disconnect();
  });

  // --- creating --------------------------------------------------------------
  it("creates a draft and lists it for its owner only", async () => {
    const owner = await makeUser();
    const id = await createDraft(owner);

    const mine = await (await list()).json();
    expect(mine.surveys).toHaveLength(1);
    expect(mine.surveys[0]).toMatchObject({ id, state: "draft", invited: 5 });

    signInAs(await makeUser());
    expect((await (await list()).json()).surveys).toHaveLength(0);
  });

  it.each([
    ["no questions", { questions: [] }],
    [
      "6 questions",
      { questions: Array(6).fill({ type: "text", text: "Another one?" }) },
    ],
    ["an unknown question type", { questions: [{ type: "file", text: "Upload it" }] }],
    ["a past closing time", { closesAt: new Date(Date.now() - 1000).toISOString() }],
    ["an operator as title", { title: { $ne: null } }],
    ["an operator as an email", { allowedEmails: [{ $ne: null }] }],
    ["an invalid email", { allowedEmails: ["not-an-email"] }],
    ["the same email in two spellings", { allowedEmails: ["a@x.com", "A@X.com"] }],
    [
      "201 emails",
      { allowedEmails: Array.from({ length: 201 }, (_, i) => `u${i}@x.com`) },
    ],
  ])("refuses a survey with %s", async (_name, bad) => {
    const owner = await makeUser();
    signInAs(owner);
    expect((await create(req(draft(bad)))).status).toBe(400);
    expect(await SurveyModel.countDocuments({ owner: owner._id })).toBe(0);
  });

  it("ignores an owner or status sent by the client", async () => {
    const owner = await makeUser();
    const other = await makeUser();
    const id = await createDraft(owner, { owner: String(other._id), status: "open" });
    const saved = await SurveyModel.findById(id);
    expect(String(saved!.owner)).toBe(String(owner._id));
    expect(saved!.status).toBe("draft");
  });

  // --- ownership -------------------------------------------------------------
  it("lets nobody but the owner read or change a survey", async () => {
    const id = await createDraft(await makeUser());
    const actions = [
      () => read(req(), at(id)),
      () => edit(req(draft({ title: "Hijacked" })), at(id)),
      () => open(req(), at(id)),
      () => close(req(), at(id)),
      () => remove(req(), at(id)),
    ];

    const stranger = await makeUser();
    for (const action of actions) {
      signInAs(stranger);
      expect((await action()).status).toBe(404);
      signInAs(null);
      expect((await action()).status).toBe(401);
    }
    const saved = await SurveyModel.findById(id);
    expect(saved).toMatchObject({ title: "Course feedback", status: "draft" });
  });

  it("answers the same for someone else's survey, a missing one and a bad id", async () => {
    const id = await createDraft(await makeUser());
    signInAs(await makeUser());
    const bodies = [];
    for (const target of [id, String(new mongoose.Types.ObjectId()), "nonsense"]) {
      const res = await read(req(), at(target));
      bodies.push([res.status, await res.json()]);
    }
    expect(bodies[1]).toEqual(bodies[0]);
    expect(bodies[2]).toEqual(bodies[0]);
  });

  // --- states and locking ----------------------------------------------------
  it("needs 5 emails to open", async () => {
    const owner = await makeUser();
    const id = await createDraft(owner, { allowedEmails: emails(4) });
    expect((await open(req(), at(id))).status).toBe(400);
    expect((await SurveyModel.findById(id))!.status).toBe("draft");

    expect((await edit(req(draft()), at(id))).status).toBe(200);
    expect((await open(req(), at(id))).status).toBe(200);
  });

  it("does not open after the closing time", async () => {
    const id = await createDraft(await makeUser());
    await SurveyModel.updateOne({ _id: id }, { closesAt: new Date(Date.now() - 1) });
    expect((await open(req(), at(id))).status).toBe(400);
    expect((await SurveyModel.findById(id))!.status).toBe("draft");
  });

  it("locks everything once open", async () => {
    const id = await createOpen(await makeUser());
    const before = (await SurveyModel.findById(id))!.toObject();

    expect((await edit(req(draft({ title: "Changed" })), at(id))).status).toBe(409);
    expect((await remove(req(), at(id))).status).toBe(409);
    expect((await open(req(), at(id))).status).toBe(409);
    expect((await SurveyModel.findById(id))!.toObject()).toEqual(before);
  });

  it("closes early and can never reopen", async () => {
    const id = await createDraft(await makeUser());
    expect((await close(req(), at(id))).status).toBe(409); // still a draft
    await open(req(), at(id));
    const closed = await close(req(), at(id));
    expect((await closed.json()).survey.state).toBe("closed");
    expect((await close(req(), at(id))).status).toBe(409);
    expect((await open(req(), at(id))).status).toBe(409);
    expect((await edit(req(draft()), at(id))).status).toBe(409);
  });

  it("stays consistent when an edit and an open arrive together", async () => {
    const owner = await makeUser();
    for (let i = 0; i < 10; i++) { // 3 writes each, within the limit of 30
      const id = await createDraft(owner);
      // The edit shortens the list, so it must never end up in an open survey.
      const [edited, opened] = await Promise.all([
        edit(req(draft({ allowedEmails: emails(1) })), at(id)),
        open(req(), at(id)),
      ]);
      const saved = (await SurveyModel.findById(id))!;
      if (opened.status === 200) {
        expect(edited.status).toBe(409);
        expect(saved.status).toBe("open");
        expect(saved.participants).toHaveLength(5);
      } else {
        expect(edited.status).toBe(200);
        expect(saved.status).toBe("draft");
      }
    }
  });

  // --- taking part -----------------------------------------------------------
  it("shows an invited person the questions, but not the owner or the list", async () => {
    const owner = await makeUser();
    const person = await makeUser();
    const others = emails(4);
    const id = await createOpen(owner, { allowedEmails: [person.email, ...others] });

    for (const via of ["email", "google"]) {
      signInAs(person, via);
      const res = await participate(req(), at(id));
      expect(res.status).toBe(200);
      const text = await res.text();
      expect(Object.keys(JSON.parse(text).survey).sort()).toEqual([
        "closesAt",
        "id",
        "invited",
        "questions",
        "state",
        "title",
      ]);
      expect(JSON.parse(text).survey.questions).toHaveLength(2);
      for (const secret of [...others, person.email, String(owner._id)]) {
        expect(text).not.toContain(secret);
      }
    }
  });

  it("matches emails without caring about capital letters", async () => {
    const id = uniq();
    const person = await makeUser({ email: `Mixed.${id}@Survey.test` });
    const survey = await createOpen(await makeUser(), {
      allowedEmails: [`MIXED.${id}@survey.TEST`, ...emails(4)],
    });
    signInAs(person);
    expect((await participate(req(), at(survey))).status).toBe(200);
  });

  it("refuses everyone who should not take part", async () => {
    const person = await makeUser();
    const unverified = await makeUser({ isVerified: false });
    const deleted = await makeUser();
    const allowedEmails = [person, unverified, deleted]
      .map((u) => u.email)
      .concat(emails(2));
    const id = await createOpen(await makeUser(), { allowedEmails });
    await UserModel.deleteOne({ _id: deleted._id });

    const status = async (user: TestUser | null, via?: string) => {
      signInAs(user, via);
      return (await participate(req(), at(id))).status;
    };
    expect(await status(person)).toBe(200);
    expect(await status(await makeUser())).toBe(404); // not on the list
    expect(await status(unverified)).toBe(401);
    expect(await status(deleted)).toBe(401);
    expect(await status(person, "github")).toBe(403);
    expect(await status(null)).toBe(401);

    // A session from before email checks has no verifiedVia at all.
    mockedSession.mockResolvedValue({ user: { _id: String(person._id) } });
    expect((await participate(req(), at(id))).status).toBe(401);
  });

  it("does not let the owner take part unless invited", async () => {
    const owner = await makeUser();
    const id = await createOpen(owner);
    expect((await participate(req(), at(id))).status).toBe(404);
  });

  it("hides drafts from invited people", async () => {
    const person = await makeUser();
    const id = await createDraft(await makeUser(), {
      allowedEmails: [person.email, ...emails(4)],
    });
    signInAs(person);
    expect((await participate(req(), at(id))).status).toBe(404);
  });

  it("treats a survey as closed the moment its time passes", async () => {
    const owner = await makeUser();
    const person = await makeUser();
    const id = await createOpen(owner, {
      allowedEmails: [person.email, ...emails(4)],
    });
    await SurveyModel.updateOne({ _id: id }, { closesAt: new Date(Date.now() - 1) });
    // Nothing has changed the stored status.
    expect((await SurveyModel.findById(id))!.status).toBe("open");

    expect((await (await read(req(), at(id))).json()).survey.state).toBe("closed");
    expect((await (await list()).json()).surveys[0].state).toBe("closed");
    signInAs(person);
    const seen = (await (await participate(req(), at(id))).json()).survey;
    expect(seen.state).toBe("closed");
    expect(seen.questions).toEqual([]);
  });

  // --- clean-up --------------------------------------------------------------
  it("deletes a draft, and all surveys when the account is deleted", async () => {
    const owner = await makeUser();
    const id = await createDraft(owner);
    expect((await remove(req(), at(id))).status).toBe(200);
    expect(await SurveyModel.exists({ _id: id })).toBeNull();

    await createOpen(owner);
    expect((await deleteAccount(req({}))).status).toBe(200);
    expect(await SurveyModel.countDocuments({ owner: owner._id })).toBe(0);
  });
});
