import SurveyModel from "@/model/Survey.model";
import { parseBody } from "@/lib/parseBody";
import { ratelimit, tooManyRequests } from "@/lib/ratelimit";
import { canBeSigned, hashToken, signBlinded } from "@/lib/surveyKeys";
import {
  fail,
  isSurveyId,
  openSurveyFilter,
  requireParticipant,
  surveyNotFound,
  type SurveyRouteContext,
} from "@/lib/surveys";
import { signRequestSchema } from "@/schemas/surveyResponseSchema";

/**
 * Sign one hidden token for one invited person. We know WHO is asking here,
 * but the token is blinded, so we cannot recognise it when it is used.
 */
export async function POST(request: Request, { params }: SurveyRouteContext) {
  const person = await requireParticipant();
  if (person.error) return person.error;
  const { success, reset } = await ratelimit.surveySign.limit(person.userId);
  if (!success) return tooManyRequests(reset);
  const { id } = await params;
  if (!isSurveyId(id)) return surveyNotFound();
  const { data, error } = await parseBody(request, signRequestSchema);
  if (error) return error;

  const invited = { ...openSurveyFilter(id), "participants.email": person.email };
  const survey = await SurveyModel.findOne(invited).select(
    "publicKey +encryptedPrivateKey"
  );
  if (!survey?.publicKey || !survey.encryptedPrivateKey) return surveyNotFound();
  if (!(await canBeSigned(survey.publicKey, data.blinded))) {
    return fail(400, "Invalid request");
  }

  // One database step: "is this person unissued?" and "mark them as issued".
  // No time is saved, not even updatedAt, because it could help match the
  // person to a response.
  const issuedFor = hashToken(data.blinded);
  const marked = await SurveyModel.updateOne(
    {
      ...openSurveyFilter(id),
      participants: {
        $elemMatch: { email: person.email, issuedFor: { $exists: false } },
      },
    },
    { $set: { "participants.$.issuedFor": issuedFor } },
    { timestamps: false }
  );

  if (marked.modifiedCount === 0) {
    // Already issued. Only a retry of the very same request may continue,
    // and signing it again gives the very same signature.
    const isRetry = await SurveyModel.exists({
      ...openSurveyFilter(id),
      participants: { $elemMatch: { email: person.email, issuedFor } },
    });
    if (!isRetry) {
      return fail(
        409,
        "You already started this survey in another browser. Please finish it there."
      );
    }
  }

  const blindSignature = await signBlinded(
    id,
    survey.encryptedPrivateKey,
    data.blinded
  );
  return Response.json({ success: true, blindSignature });
}
