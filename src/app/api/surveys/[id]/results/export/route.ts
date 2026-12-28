import { csvResponse } from "@/lib/csv";
import { loadResults } from "@/lib/surveyResults";
import type { SurveyRouteContext } from "@/lib/surveys";

/** The same results as a CSV file, behind the same lock. */
export async function GET(_request: Request, { params }: SurveyRouteContext) {
  const { results, error } = await loadResults((await params).id);
  if (error) return error;

  const rows = results.questions.flatMap((q) =>
    q.type === "rating"
      ? q.counts.map((count, i) => [q.text, String(i + 1), String(count)])
      : q.answers.map((answer) => [q.text, answer, "1"])
  );
  return csvResponse(
    [["Question", "Answer", "People"], ...rows],
    "whistr-survey-results.csv"
  );
}
