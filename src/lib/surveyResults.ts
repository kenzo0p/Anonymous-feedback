import { randomInt } from "crypto";
import { fail, isSurveyId, requireOwner, surveyNotFound } from "@/lib/surveys";
import SurveyModel, {
  type Survey,
  type SurveyQuestion,
} from "@/model/Survey.model";
import SurveyResponseModel, {
  type SurveyAnswer,
} from "@/model/SurveyResponse.model";
import { MIN_RESPONSES } from "@/schemas/surveySchema";
import type { QuestionResult, SurveyResults } from "@/types/survey";

/**
 * A response that was being saved when the survey closed can arrive a moment
 * later. Waiting stops it from showing up as "the new one" in the results.
 */
export const RESULTS_WAIT_MS = 60_000;

/** Random order, using secure random numbers (Fisher-Yates shuffle). */
export function shuffle<T>(items: T[]): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

function questionResult(
  { id, type, text }: SurveyQuestion,
  answers: SurveyAnswer[]
): QuestionResult {
  const values = answers.filter((a) => a.questionId === id).map((a) => a.value);
  if (type === "text") {
    return { id, type, text, answers: shuffle(values.map(String).filter(Boolean)) };
  }
  const counts = [1, 2, 3, 4, 5].map(
    (rating) => values.filter((v) => v === rating).length
  );
  const total = values.reduce<number>((sum, v) => sum + Number(v), 0);
  return { id, type, text, counts, average: total / values.length };
}

export interface Unlocked {
  survey: Survey;
  responses: { answers: SurveyAnswer[] }[];
  owner: { userId: string; email: string };
}

/**
 * The one lock on every result. The results page, the export and the AI
 * summary must all load answers through here.
 *
 * Unlocked means: the caller owns the survey, it closed at least a minute ago,
 * and it has at least 5 responses. Every locked case gives the same answer, so
 * the reply never says how many people have responded.
 */
export async function loadUnlocked(
  id: string
): Promise<(Unlocked & { error?: undefined }) | { error: Response }> {
  const owner = await requireOwner();
  if (owner.error) return { error: owner.error };
  if (!isSurveyId(id)) return { error: surveyNotFound() };
  const survey = await SurveyModel.findOne({ _id: id, owner: owner.userId });
  if (!survey) return { error: surveyNotFound() };

  const locked = { error: fail(403, "Results are not available yet.") };
  // An early close moves closesAt to that moment, so this covers both ways.
  const closedLongEnough =
    survey.status !== "draft" &&
    survey.closesAt.getTime() <= Date.now() - RESULTS_WAIT_MS;
  if (!closedLongEnough) return locked;

  const responses = await SurveyResponseModel.find({ survey: survey._id })
    .select("answers -_id")
    .lean();
  if (responses.length < MIN_RESPONSES) return locked;
  return { survey, responses, owner };
}

/** What the owner may see of an unlocked survey. */
export function toResults({ survey, responses }: Unlocked): SurveyResults {

  // Each question is shuffled on its own, so nobody can see that two answers
  // came from the same person.
  const answers = responses.flatMap((response) => response.answers);
  return {
    title: survey.title,
    responses: responses.length,
    questions: survey.questions.map((q) => questionResult(q, answers)),
  };
}
