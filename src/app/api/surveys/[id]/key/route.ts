import dbConnect from "@/lib/dbConnect";
import SurveyModel from "@/model/Survey.model";
import {
  isSurveyId,
  openSurveyFilter,
  surveyNotFound,
  type SurveyRouteContext,
} from "@/lib/surveys";

/**
 * The survey's public key. The browser asks for it without cookies, so the
 * server cannot give one person a special key and recognise them later.
 */
export async function GET(_request: Request, { params }: SurveyRouteContext) {
  const { id } = await params;
  if (!isSurveyId(id)) return surveyNotFound();
  await dbConnect();
  const survey = await SurveyModel.findOne(openSurveyFilter(id)).select(
    "publicKey"
  );
  if (!survey?.publicKey) return surveyNotFound();
  return Response.json({ success: true, publicKey: survey.publicKey });
}
