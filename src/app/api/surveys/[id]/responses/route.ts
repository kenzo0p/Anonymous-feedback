import dbConnect from "@/lib/dbConnect";
import { containsBlockedContent } from "@/lib/moderation";
import { parseBody } from "@/lib/parseBody";
import {
  getClientIp,
  ratelimit,
  shortLivedKey,
  tooManyRequests,
} from "@/lib/ratelimit";
import { hashToken, verifyToken } from "@/lib/surveyKeys";
import {
  fail,
  isSurveyId,
  openSurveyFilter,
  surveyNotFound,
  type SurveyRouteContext,
} from "@/lib/surveys";
import SurveyModel from "@/model/Survey.model";
import SurveyResponseModel from "@/model/SurveyResponse.model";
import {
  answersSchema,
  submitResponseSchema,
} from "@/schemas/surveyResponseSchema";

/**
 * Save one anonymous response. This route must never learn who is sending it:
 * no session, no cookies, and nothing about the request is stored or logged.
 */
export async function POST(request: Request, { params }: SurveyRouteContext) {
  // Our page sends no cookies. If some arrive, something is wrong, so refuse
  // instead of quietly receiving a login together with the answers.
  if (request.headers.has("cookie")) {
    return fail(400, "Responses must be sent without cookies.");
  }
  const { success, reset } = await ratelimit.surveySubmit.limit(
    shortLivedKey(getClientIp(request))
  );
  if (!success) return tooManyRequests(reset);

  const { id } = await params;
  if (!isSurveyId(id)) return surveyNotFound();
  const { data, error } = await parseBody(request, submitResponseSchema);
  if (error) return error;

  try {
    await dbConnect();
    const survey = await SurveyModel.findOne(openSurveyFilter(id)).select(
      "publicKey questions"
    );
    if (!survey?.publicKey) return fail(403, "This survey is not open.");
    if (!(await verifyToken(survey.publicKey, data.token, data.signature))) {
      return fail(403, "This response could not be verified.");
    }

    const answers = answersSchema(survey.questions).safeParse(data.answers);
    if (!answers.success) {
      return fail(400, answers.error.issues[0]?.message ?? "Invalid answers");
    }
    const values = Object.entries(answers.data);
    if (values.some(([, v]) => containsBlockedContent(String(v)))) {
      return fail(400, "An answer contains blocked content. Please change it.");
    }

    await SurveyResponseModel.create({
      _id: hashToken(data.token),
      survey: survey._id,
      answers: values.map(([questionId, value]) => ({ questionId, value })),
    });
    return Response.json({ success: true, message: "Response saved" }, { status: 201 });
  } catch (err) {
    if ((err as { code?: unknown }).code === 11000) {
      return fail(409, "This response was already sent.");
    }
    // Never log the error itself: it can contain the answers or the token hash.
    console.error("Saving a survey response failed");
    return fail(500, "Something went wrong. Please try again.");
  }
}
