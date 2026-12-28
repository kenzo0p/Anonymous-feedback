import { createSummary } from "@/lib/surveySummary";
import type { SurveyRouteContext } from "@/lib/surveys";

export const maxDuration = 60; // seconds; the AI call may take up to 45

export async function POST(_request: Request, { params }: SurveyRouteContext) {
  return createSummary((await params).id);
}
