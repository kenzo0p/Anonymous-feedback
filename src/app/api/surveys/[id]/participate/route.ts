import SurveyModel from "@/model/Survey.model";
import {
  isSurveyId,
  requireParticipant,
  surveyNotFound,
  surveyState,
  type SurveyRouteContext,
} from "@/lib/surveys";

/** What an invited person sees. Never includes the owner or the email list. */
export async function GET(_request: Request, { params }: SurveyRouteContext) {
  const person = await requireParticipant();
  if (person.error) return person.error;
  const { id } = await params;
  if (!isSurveyId(id)) return surveyNotFound();

  // Drafts and surveys you are not invited to look the same as missing ones.
  const survey = await SurveyModel.findOne({
    _id: id,
    status: { $ne: "draft" },
    "participants.email": person.email,
  });
  if (!survey) return surveyNotFound();

  const state = surveyState(survey);
  return Response.json({
    success: true,
    survey: {
      id: String(survey._id),
      title: survey.title,
      state,
      closesAt: survey.closesAt,
      invited: survey.participants.length,
      questions:
        state === "open"
          ? survey.questions.map(({ id, type, text }) => ({ id, type, text }))
          : [],
    },
  });
}
