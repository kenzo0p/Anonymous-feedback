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
import { randomBytes } from "crypto";
import mongoose from "mongoose";

vi.mock("next-auth", () => ({ getServerSession: vi.fn() }));

import { getServerSession } from "next-auth";
import UserModel from "@/model/User.model";
import MessageModel from "@/model/Message.model";
import SurveyModel, { type SurveyStatus } from "@/model/Survey.model";
import SurveyResponseModel from "@/model/SurveyResponse.model";
import { POST as close } from "@/app/api/surveys/[id]/close/route";
import { GET as results } from "@/app/api/surveys/[id]/results/route";
import { GET as exportCsv } from "@/app/api/surveys/[id]/results/export/route";
import { GET as exportInbox } from "@/app/api/export/route";
import { RESULTS_WAIT_MS } from "@/lib/surveyResults";

const uri = process.env.MONGODB_URI;
const mockedSession = getServerSession as unknown as Mock;

let n = 0;
const uniq = () => `${Date.now().toString(36)}${n++}`;
const createdUserIds: mongoose.Types.ObjectId[] = [];

async function makeUser() {
  const id = uniq();
  const user = await UserModel.create({
    username: `x${id}`,
    email: `${id}@results.test`,
    isVerified: true,
  });
  createdUserIds.push(user._id as mongoose.Types.ObjectId);
  return user._id as mongoose.Types.ObjectId;
}

const signInAs = (userId: mongoose.Types.ObjectId | null) =>
  mockedSession.mockResolvedValue(
    userId && { user: { _id: String(userId), verifiedVia: "email" } }
  );

const req = () => new Request("http://localhost/api");
const at = (id: string) => ({ params: Promise.resolve({ id }) });

const HOUR = 3_600_000;
const longAgo = () => new Date(Date.now() - HOUR);
const later = () => new Date(Date.now() + HOUR);

/** How responses are made is tested elsewhere; here we save them directly. */
async function makeSurvey(
  owner: mongoose.Types.ObjectId,
  fields: { status: SurveyStatus; closesAt: Date },
  answers: { q1: number; q2?: string }[]
): Promise<string> {
  const survey = await SurveyModel.create({
    owner,
    title: "Course feedback",
    questions: [
      { id: "q1", type: "rating", text: "How clear was it?" },
      { id: "q2", type: "text", text: "What should change?" },
    ],
    participants: Array.from({ length: 5 }, (_, i) => ({ email: `p${i}@x.com` })),
    ...fields,
  });
  await SurveyResponseModel.insertMany(
    answers.map(({ q1, q2 = "" }) => ({
      _id: randomBytes(32).toString("base64url"),
      survey: survey._id,
      answers: [
        { questionId: "q1", value: q1 },
        { questionId: "q2", value: q2 },
      ],
    }))
  );
  return String(survey._id);
}

const people = (count: number) =>
  Array.from({ length: count }, (_, i) => ({ q1: (i % 5) + 1, q2: `Idea ${i}` }));

const LOCKED = { success: false, message: "Results are not available yet." };

async function expectLocked(id: string) {
  for (const route of [results, exportCsv]) {
    const res = await route(req(), at(id));
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual(LOCKED); // nothing else, such as a count
  }
}

async function expectUnlocked(id: string) {
  for (const route of [results, exportCsv]) {
    expect((await route(req(), at(id))).status).toBe(200);
  }
}

describe.skipIf(!uri)("survey results (integration)", () => {
  let owner: mongoose.Types.ObjectId;

  beforeAll(async () => {
    await mongoose.connect(uri as string);
  });
  beforeEach(async () => {
    mockedSession.mockReset();
    owner = await makeUser();
    signInAs(owner);
  });
  afterAll(async () => {
    const surveys = await SurveyModel.distinct("_id", {
      owner: { $in: createdUserIds },
    });
    await SurveyResponseModel.deleteMany({ survey: { $in: surveys } });
    await SurveyModel.deleteMany({ _id: { $in: surveys } });
    await MessageModel.deleteMany({ recipient: { $in: createdUserIds } });
    await UserModel.deleteMany({ _id: { $in: createdUserIds } });
    await mongoose.disconnect();
  });

  // --- the lock --------------------------------------------------------------
  it("stays locked with 4 responses after closing", async () => {
    await expectLocked(
      await makeSurvey(owner, { status: "closed", closesAt: longAgo() }, people(4))
    );
  });

  it("unlocks with 5 responses after closing", async () => {
    await expectUnlocked(
      await makeSurvey(owner, { status: "closed", closesAt: longAgo() }, people(5))
    );
  });

  it("stays locked while open, even with 5 responses", async () => {
    await expectLocked(
      await makeSurvey(owner, { status: "open", closesAt: later() }, people(5))
    );
  });

  it("unlocks when the closing time passes without anyone closing it", async () => {
    await expectUnlocked(
      await makeSurvey(owner, { status: "open", closesAt: longAgo() }, people(5))
    );
  });

  it("stays locked for a draft with a past closing time", async () => {
    await expectLocked(
      await makeSurvey(owner, { status: "draft", closesAt: longAgo() }, people(5))
    );
  });

  it("counts only the survey's own responses", async () => {
    await makeSurvey(owner, { status: "closed", closesAt: longAgo() }, people(5));
    await expectLocked(
      await makeSurvey(owner, { status: "closed", closesAt: longAgo() }, people(4))
    );
  });

  it("waits a minute after an early close", async () => {
    const id = await makeSurvey(
      owner,
      { status: "open", closesAt: later() },
      people(5)
    );
    const before = Date.now();
    expect((await close(req(), at(id))).status).toBe(200);
    const { closesAt } = (await SurveyModel.findById(id))!;
    expect(closesAt.getTime()).toBeGreaterThanOrEqual(before);
    expect(closesAt.getTime()).toBeLessThanOrEqual(Date.now());
    await expectLocked(id);

    const clock = vi.spyOn(Date, "now");
    try {
      clock.mockReturnValue(closesAt.getTime() + RESULTS_WAIT_MS - 1);
      await expectLocked(id);
      clock.mockReturnValue(closesAt.getTime() + RESULTS_WAIT_MS);
      await expectUnlocked(id);
    } finally {
      clock.mockRestore();
    }
  });

  it("does not move the closing time when closed after it has passed", async () => {
    const closesAt = longAgo();
    const id = await makeSurvey(owner, { status: "open", closesAt }, people(5));
    expect((await close(req(), at(id))).status).toBe(200);
    expect((await SurveyModel.findById(id))!.closesAt).toEqual(closesAt);
  });

  it("shows results to nobody but the owner", async () => {
    const id = await makeSurvey(
      owner,
      { status: "closed", closesAt: longAgo() },
      people(5)
    );
    const stranger = await makeUser();
    for (const route of [results, exportCsv]) {
      signInAs(stranger);
      expect((await route(req(), at(id))).status).toBe(404);
      signInAs(null);
      expect((await route(req(), at(id))).status).toBe(401);
      signInAs(owner);
      expect((await route(req(), at("nonsense"))).status).toBe(404);
    }
  });

  // --- the content -----------------------------------------------------------
  it("adds up ratings and lists texts, without ids", async () => {
    const id = await makeSurvey(
      owner,
      { status: "closed", closesAt: longAgo() },
      [
        { q1: 5, q2: "Slower" },
        { q1: 5 },
        { q1: 4, q2: "Faster" },
        { q1: 1 },
        { q1: 1, q2: "More breaks" },
      ]
    );
    const text = await (await results(req(), at(id))).text();
    const body = JSON.parse(text).results;
    expect(Object.keys(body).sort()).toEqual(["questions", "responses", "title"]);
    expect(body.responses).toBe(5);
    expect(body.questions[0]).toEqual({
      id: "q1",
      type: "rating",
      text: "How clear was it?",
      counts: [2, 0, 0, 1, 2],
      average: 3.2,
    });
    // Blank answers are left out.
    expect(body.questions[1].answers.sort()).toEqual([
      "Faster",
      "More breaks",
      "Slower",
    ]);
    for (const { _id } of await SurveyResponseModel.find({ survey: id })) {
      expect(text).not.toContain(_id);
    }
  });

  it("mixes each question on its own, differently every time", async () => {
    const survey = await SurveyModel.create({
      owner,
      title: "Two text questions",
      questions: [
        { id: "q1", type: "text", text: "First question" },
        { id: "q2", type: "text", text: "Second question" },
      ],
      status: "closed",
      closesAt: longAgo(),
    });
    await SurveyResponseModel.insertMany(
      Array.from({ length: 20 }, (_, i) => ({
        _id: randomBytes(32).toString("base64url"),
        survey: survey._id,
        answers: [
          { questionId: "q1", value: `person ${i}` },
          { questionId: "q2", value: `person ${i}` },
        ],
      }))
    );
    const load = async () => {
      const res = await results(req(), at(String(survey._id)));
      const [first, second] = (await res.json()).results.questions;
      return [first.answers, second.answers] as string[][];
    };
    // With 20 answers, two equal orders by chance are practically impossible.
    const [a1, a2] = await load();
    const [b1] = await load();
    expect(a1).not.toEqual(a2);
    expect(a1).not.toEqual(b1);
    expect([...a1].sort()).toEqual([...a2].sort());
  });

  it("exports the same results as CSV, with formulas made harmless", async () => {
    const id = await makeSurvey(
      owner,
      { status: "closed", closesAt: longAgo() },
      [
        { q1: 5, q2: '=HYPERLINK("http://evil.test","Click")' },
        { q1: 5, q2: "Fine, thanks" },
        { q1: 4 },
        { q1: 4 },
        { q1: 4 },
      ]
    );
    const res = await exportCsv(req(), at(id));
    expect(res.headers.get("content-type")).toContain("text/csv");
    const lines = (await res.text()).split("\r\n");
    expect(lines.slice(0, 6)).toEqual([
      "Question,Answer,People",
      "How clear was it?,1,0",
      "How clear was it?,2,0",
      "How clear was it?,3,0",
      "How clear was it?,4,3",
      "How clear was it?,5,2",
    ]);
    expect(lines.slice(6).sort()).toEqual([
      'What should change?,"\'=HYPERLINK(""http://evil.test"",""Click"")",1',
      'What should change?,"Fine, thanks",1',
    ]);
  });

  it("makes formulas harmless in the inbox export too", async () => {
    await MessageModel.create({
      recipient: owner,
      content: "=1+1 is a formula",
      senderIpHash: "x",
    });
    const csv = await (
      await exportInbox(new Request("http://localhost/api/export?format=csv"))
    ).text();
    expect(csv).toContain(",'=1+1 is a formula");
  });
});
