import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/options";
import dbConnect from "@/lib/dbConnect";
import { ratelimit, tooManyRequests } from "@/lib/ratelimit";
import { normalizeEmail } from "@/lib/userEmail";
import SurveyModel, {
  type Survey,
  type SurveyStatus,
} from "@/model/Survey.model";
import UserModel from "@/model/User.model";
import type { SurveyDraft } from "@/schemas/surveySchema";

export type SurveyRouteContext = { params: Promise<{ id: string }> };

export function fail(status: number, message: string): Response {
  return Response.json({ success: false, message }, { status });
}

/** Same answer for "missing" and "not yours", so nobody can probe for ids. */
export function surveyNotFound(): Response {
  return fail(404, "Survey not found");
}

export function isSurveyId(id: string): boolean {
  return /^[a-f\d]{24}$/i.test(id);
}

/**
 * The real state. An open survey whose time has passed IS closed, even though
 * nothing has updated the database yet, so no background job is needed.
 */
export function surveyState(
  survey: Pick<Survey, "status" | "closesAt">,
  now = Date.now()
): SurveyStatus {
  return survey.status === "open" && survey.closesAt.getTime() <= now
    ? "closed"
    : survey.status;
}

/** Finds a survey only while it accepts answers. */
export function openSurveyFilter(id: string) {
  return { _id: id, status: "open" as const, closesAt: { $gt: new Date() } };
}

/** Turn validated input into database fields. */
export function draftFields(draft: SurveyDraft) {
  return {
    title: draft.title,
    questions: draft.questions.map((q, i) => ({ id: `q${i + 1}`, ...q })),
    closesAt: draft.closesAt,
    participants: draft.allowedEmails.map((email) => ({ email })),
  };
}

/** What the owner may see. */
export function ownerView(survey: Survey) {
  return {
    id: String(survey._id),
    title: survey.title,
    state: surveyState(survey),
    closesAt: survey.closesAt,
    questions: survey.questions.map(({ id, type, text }) => ({ id, type, text })),
    allowedEmails: survey.participants.map((p) => p.email),
  };
}

type Identity =
  | { userId: string; email: string; error?: undefined }
  | { userId?: undefined; email?: undefined; error: Response };

async function loadUser(userId: string | undefined): Promise<Identity> {
  if (!userId) return { error: fail(401, "Not authenticated") };
  await dbConnect();
  // Read the account again: a session can outlive a deleted account.
  const user = await UserModel.findById(userId).select("email isVerified");
  if (!user?.isVerified) return { error: fail(401, "Not authenticated") };
  return { userId, email: normalizeEmail(user.email) };
}

/** The signed-in owner. Changes are rate limited; reads are not. */
export async function requireOwner({ write = false } = {}): Promise<Identity> {
  const session = await getServerSession(authOptions);
  const identity = await loadUser(session?.user?._id);
  if (identity.error || !write) return identity;
  const { success, reset } = await ratelimit.surveyWrite.limit(identity.userId);
  return success ? identity : { error: tooManyRequests(reset) };
}

/** A person whose email was proved by Google or by our own emailed code. */
export async function requireParticipant(): Promise<Identity> {
  const session = await getServerSession(authOptions);
  if (!session?.user?._id) return { error: fail(401, "Not authenticated") };
  const { verifiedVia } = session.user;
  if (verifiedVia === "github") {
    return {
      error: fail(403, "Surveys need a Google or email sign-in, not GitHub."),
    };
  }
  if (verifiedVia !== "google" && verifiedVia !== "email") {
    return { error: fail(401, "Please sign in again to take part.") };
  }
  return loadUser(session.user._id);
}

/** Explain why a draft-only or open-only update matched nothing. */
export async function explainNoMatch(
  id: string,
  owner: string,
  message: string
): Promise<Response> {
  const exists = await SurveyModel.exists({ _id: id, owner });
  return exists ? fail(409, message) : surveyNotFound();
}
