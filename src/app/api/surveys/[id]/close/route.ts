import SurveyModel from "@/model/Survey.model";
import {
  explainNoMatch,
  isSurveyId,
  ownerView,
  requireOwner,
  surveyNotFound,
  type SurveyRouteContext,
} from "@/lib/surveys";

/** Close an open survey early. There is deliberately no way to reopen it. */
export async function POST(_request: Request, { params }: SurveyRouteContext) {
  const owner = await requireOwner({ write: true });
  if (owner.error) return owner.error;
  const { id } = await params;
  if (!isSurveyId(id)) return surveyNotFound();

  const survey = await SurveyModel.findOneAndUpdate(
    { _id: id, owner: owner.userId, status: "open" },
    // $min keeps the earlier time, so closing late cannot move it forward.
    { $set: { status: "closed" }, $min: { closesAt: new Date() } },
    { returnDocument: "after" }
  );
  if (!survey) {
    return explainNoMatch(id, owner.userId, "Only an open survey can be closed.");
  }
  return Response.json({
    success: true,
    message: "Survey closed",
    survey: ownerView(survey),
  });
}
