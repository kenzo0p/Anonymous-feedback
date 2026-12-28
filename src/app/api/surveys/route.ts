import SurveyModel from "@/model/Survey.model";
import { parseBody } from "@/lib/parseBody";
import { draftFields, ownerView, requireOwner, surveyState } from "@/lib/surveys";
import { surveyDraftSchema } from "@/schemas/surveySchema";

/** List the signed-in owner's surveys. */
export async function GET() {
  const owner = await requireOwner();
  if (owner.error) return owner.error;

  const surveys = await SurveyModel.find({ owner: owner.userId }).sort({
    createdAt: -1,
  });
  return Response.json({
    success: true,
    surveys: surveys.map((s) => ({
      id: String(s._id),
      title: s.title,
      state: surveyState(s),
      closesAt: s.closesAt,
      invited: s.participants.length,
    })),
  });
}

/** Create a draft. */
export async function POST(request: Request) {
  const owner = await requireOwner({ write: true });
  if (owner.error) return owner.error;
  const { data, error } = await parseBody(request, surveyDraftSchema);
  if (error) return error;

  const survey = await SurveyModel.create({
    owner: owner.userId,
    ...draftFields(data),
  });
  return Response.json(
    { success: true, message: "Draft saved", survey: ownerView(survey) },
    { status: 201 }
  );
}
