import SurveyModel from "@/model/Survey.model";
import {
  fail,
  isSurveyId,
  ownerView,
  requireOwner,
  surveyNotFound,
  type SurveyRouteContext,
} from "@/lib/surveys";
import { createSurveyKeys } from "@/lib/surveyKeys";
import { MIN_PARTICIPANTS } from "@/schemas/surveySchema";

/**
 * Open a draft. This locks its questions, closing time and email list, and
 * gives the survey its own signing keys.
 */
export async function POST(_request: Request, { params }: SurveyRouteContext) {
  const owner = await requireOwner({ write: true });
  if (owner.error) return owner.error;
  const { id } = await params;
  if (!isSurveyId(id)) return surveyNotFound();

  // Every condition is in the filter, so a simultaneous edit cannot slip a
  // short list or a past closing time into an open survey.
  const survey = await SurveyModel.findOneAndUpdate(
    {
      _id: id,
      owner: owner.userId,
      status: "draft",
      closesAt: { $gt: new Date() },
      [`participants.${MIN_PARTICIPANTS - 1}`]: { $exists: true },
    },
    // aiNotice: from this version on, participants see the AI notice first.
    { $set: { status: "open", aiNotice: true, ...(await createSurveyKeys(id)) } },
    { returnDocument: "after" }
  );
  if (survey) {
    return Response.json({
      success: true,
      message: "Survey opened",
      survey: ownerView(survey),
    });
  }

  const current = await SurveyModel.findOne({ _id: id, owner: owner.userId });
  if (!current) return surveyNotFound();
  if (current.status !== "draft") {
    return fail(409, "This survey has already been opened.");
  }
  if (current.participants.length < MIN_PARTICIPANTS) {
    return fail(400, `Add at least ${MIN_PARTICIPANTS} emails before opening.`);
  }
  return fail(400, "The closing time must be in the future.");
}
