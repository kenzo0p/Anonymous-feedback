import { loadUnlocked, toResults } from "@/lib/surveyResults";
import { summaryBlockedReason } from "@/lib/surveySummary";
import type { SurveyRouteContext } from "@/lib/surveys";

export async function GET(_request: Request, { params }: SurveyRouteContext) {
  const unlocked = await loadUnlocked((await params).id);
  if (unlocked.error) return unlocked.error;
  return Response.json({
    success: true,
    results: toResults(unlocked),
    ai: {
      summary: unlocked.survey.summary ?? null,
      blockedReason: summaryBlockedReason(unlocked),
    },
  });
}
