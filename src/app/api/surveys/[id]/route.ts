import SurveyModel from "@/model/Survey.model";
import { parseBody } from "@/lib/parseBody";
import {
  draftFields,
  explainNoMatch,
  isSurveyId,
  ownerView,
  requireOwner,
  surveyNotFound,
  type SurveyRouteContext,
} from "@/lib/surveys";
import { surveyDraftSchema } from "@/schemas/surveySchema";

export async function GET(_request: Request, { params }: SurveyRouteContext) {
  const owner = await requireOwner();
  if (owner.error) return owner.error;
  const { id } = await params;
  if (!isSurveyId(id)) return surveyNotFound();

  const survey = await SurveyModel.findOne({ _id: id, owner: owner.userId });
  if (!survey) return surveyNotFound();
  return Response.json({ success: true, survey: ownerView(survey) });
}

/** Edit a draft. `status: "draft"` in the filter is what locks it. */
export async function PATCH(request: Request, { params }: SurveyRouteContext) {
  const owner = await requireOwner({ write: true });
  if (owner.error) return owner.error;
  const { id } = await params;
  if (!isSurveyId(id)) return surveyNotFound();
  const { data, error } = await parseBody(request, surveyDraftSchema);
  if (error) return error;

  // Check and change happen in one database step, so an edit can never land
  // after the survey has opened.
  const survey = await SurveyModel.findOneAndUpdate(
    { _id: id, owner: owner.userId, status: "draft" },
    { $set: draftFields(data) },
    { returnDocument: "after", runValidators: true }
  );
  if (!survey) {
    return explainNoMatch(
      id,
      owner.userId,
      "This survey has been opened, so it can no longer be changed."
    );
  }
  return Response.json({
    success: true,
    message: "Draft saved",
    survey: ownerView(survey),
  });
}

export async function DELETE(_request: Request, { params }: SurveyRouteContext) {
  const owner = await requireOwner({ write: true });
  if (owner.error) return owner.error;
  const { id } = await params;
  if (!isSurveyId(id)) return surveyNotFound();

  const result = await SurveyModel.deleteOne({
    _id: id,
    owner: owner.userId,
    status: "draft",
  });
  if (result.deletedCount === 0) {
    return explainNoMatch(id, owner.userId, "Only drafts can be deleted.");
  }
  return Response.json({ success: true, message: "Draft deleted" });
}
