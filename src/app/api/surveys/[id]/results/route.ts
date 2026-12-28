import { loadResults } from "@/lib/surveyResults";
import type { SurveyRouteContext } from "@/lib/surveys";

export async function GET(_request: Request, { params }: SurveyRouteContext) {
  const { results, error } = await loadResults((await params).id);
  if (error) return error;
  return Response.json({ success: true, results });
}
