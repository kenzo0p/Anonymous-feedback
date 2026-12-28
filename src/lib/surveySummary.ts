import { containsBlockedContent } from "@/lib/moderation";
import { ratelimit, tooManyRequests } from "@/lib/ratelimit";
import { namesFromEmails, redact } from "@/lib/redact";
import { getSummaryProvider, type SummaryInput } from "@/lib/summaryProvider";
import { loadUnlocked, shuffle, type Unlocked } from "@/lib/surveyResults";
import { fail } from "@/lib/surveys";
import SurveyModel, { type AiSummary } from "@/model/Survey.model";
import { aiThemesSchema, type AiThemes } from "@/schemas/summarySchema";

/** A theme is shown only if at least this many different people support it. */
export const MIN_PEOPLE_PER_THEME = 3;

// Keeps one request small and cheap. Longer surveys get shortened answers.
export const MAX_CHARACTERS = 200_000;

// If the server stops halfway, another try is allowed after this time.
const CLAIM_MS = 2 * 60_000;

interface NumberedAnswer {
  person: number; // stays on our server
  questionId: string;
  text: string;
}

function textAnswers({ survey, responses }: Unlocked): NumberedAnswer[] {
  const textIds = new Set(
    survey.questions.filter((q) => q.type === "text").map((q) => q.id)
  );
  return responses.flatMap((response, person) =>
    response.answers
      .filter((a) => textIds.has(a.questionId) && String(a.value).trim())
      .map((a) => ({ person, questionId: a.questionId, text: String(a.value) }))
  );
}

/** Why this survey cannot have a summary, or null if it can. */
export function summaryBlockedReason(unlocked: Unlocked): string | null {
  if (!unlocked.survey.aiNotice) {
    return "People who answered this survey were not told about AI summaries, so their answers can't be sent to one.";
  }
  const people = new Set(textAnswers(unlocked).map((a) => a.person));
  return people.size < MIN_PEOPLE_PER_THEME
    ? "There are not enough text answers to summarise."
    : null;
}

/** Turn the AI's groups into themes. All counting happens here, in code. */
export function buildThemes(
  { themes }: AiThemes,
  answers: Pick<NumberedAnswer, "person">[],
  names: string[]
): AiSummary["themes"] {
  return themes
    .map((theme) => ({
      title: redact(theme.title, names),
      action: redact(theme.action, names),
      // Answer numbers start at 1. Invented ones match nobody, and one person
      // counts once however many of their answers are listed.
      people: new Set(
        theme.answers.flatMap((number) => answers[number - 1]?.person ?? [])
      ).size,
    }))
    .filter(
      (theme) =>
        theme.people >= MIN_PEOPLE_PER_THEME &&
        !containsBlockedContent(`${theme.title} ${theme.action}`)
    )
    .sort((a, b) => b.people - a.people);
}

/** Create the summary once. Later calls return the saved one. */
export async function createSummary(id: string): Promise<Response> {
  const unlocked = await loadUnlocked(id);
  if (unlocked.error) return unlocked.error;
  const { survey, owner } = unlocked;
  if (survey.summary) {
    return Response.json({ success: true, summary: survey.summary });
  }
  const blocked = summaryBlockedReason(unlocked);
  if (blocked) return fail(409, blocked);

  // Every call costs money.
  const { success, reset } = await ratelimit.summary.limit(owner.userId);
  if (!success) return tooManyRequests(reset);

  // One database step decides who makes the call, so two clicks pay only once.
  const claim = new Date();
  const claimed = await SurveyModel.updateOne(
    {
      _id: id,
      summary: { $exists: false },
      $or: [
        { summaryStartedAt: { $exists: false } },
        { summaryStartedAt: { $lt: new Date(claim.getTime() - CLAIM_MS) } },
      ],
    },
    { $set: { summaryStartedAt: claim } }
  );
  if (claimed.modifiedCount === 0) {
    return fail(409, "The summary is already being created. Please wait a moment.");
  }

  try {
    const names = namesFromEmails([
      owner.email,
      ...survey.participants.map((p) => p.email),
    ]);
    const answers = shuffle(textAnswers(unlocked)).map((answer) => ({
      ...answer,
      text: redact(answer.text, names),
    }));
    const total = answers.reduce((sum, a) => sum + a.text.length, 0);
    const shortened = total > MAX_CHARACTERS;
    const limit = shortened
      ? Math.floor(MAX_CHARACTERS / answers.length)
      : Infinity;

    const input: SummaryInput = survey.questions
      .filter((q) => q.type === "text")
      .map((q) => ({
        question: redact(q.text, names),
        answers: answers.flatMap((a, i) =>
          a.questionId === q.id
            ? [{ number: i + 1, text: a.text.slice(0, limit) }]
            : []
        ),
      }));

    const provider = getSummaryProvider();
    const output = aiThemesSchema.parse(await provider.findThemes(input));
    const summary: AiSummary = {
      themes: buildThemes(output, answers, names),
      shortened,
      isSample: provider.isSample,
    };
    await SurveyModel.updateOne(
      { _id: id, summary: { $exists: false } },
      { $set: { summary }, $unset: { summaryStartedAt: "" } }
    );
    return Response.json({ success: true, summary });
  } catch (error) {
    // Log only the status: the error itself can contain answers or key hints.
    console.error(
      "Creating a survey summary failed",
      (error as { status?: unknown })?.status ?? "no status"
    );
    await SurveyModel.updateOne(
      { _id: id, summaryStartedAt: claim },
      { $unset: { summaryStartedAt: "" } }
    );
    return fail(502, "The summary could not be created. Please try again.");
  }
}
