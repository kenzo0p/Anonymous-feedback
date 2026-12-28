import type { BlindedToken } from "@/lib/blindToken";

/** The browser's half of the anonymous flow. */

export type Answers = Record<string, number | string>;

/** What this browser remembers about one survey, for one account. */
export type Progress =
  | { step: "signing"; blinded: BlindedToken }
  | { step: "ready"; token: string; signature: string; answers: Answers }
  | { step: "sent" };

export class SurveyError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

// Shared computers exist, so progress is kept per account.
const storageKey = (surveyId: string, userId: string) =>
  `whistr:survey:${surveyId}:${userId}`;

export function loadProgress(surveyId: string, userId: string): Progress | null {
  try {
    const saved = localStorage.getItem(storageKey(surveyId, userId));
    return saved ? (JSON.parse(saved) as Progress) : null;
  } catch {
    return null;
  }
}

export function saveProgress(
  surveyId: string,
  userId: string,
  progress: Progress | null
): void {
  const key = storageKey(surveyId, userId);
  if (progress) localStorage.setItem(key, JSON.stringify(progress));
  else localStorage.removeItem(key);
}

async function call<T>(url: string, init: RequestInit): Promise<T> {
  const res = await fetch(url, init).catch(() => null);
  const body = await res?.json().catch(() => null);
  if (!res?.ok || !body) {
    throw new SurveyError(
      body?.message ?? "Something went wrong. Please try again.",
      res?.status ?? 0
    );
  }
  return body as T;
}

const post = (body: unknown): RequestInit => ({
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify(body),
});

// "omit" leaves out the login cookie, so these two requests carry no account.
const ANONYMOUS: RequestInit = {
  credentials: "omit",
  referrerPolicy: "no-referrer",
  cache: "no-store",
};

/**
 * Steps 1-3: make a token, have it signed while hidden, reveal the signature.
 * The hidden token is saved before asking, so a retry sends the same one.
 */
export async function getSignedToken(
  surveyId: string,
  userId: string
): Promise<Progress> {
  // Another tab may have started in the meantime.
  const saved = loadProgress(surveyId, userId);
  if (saved && saved.step !== "signing") return saved;

  // Loaded only when needed: the crypto library is large.
  const { createBlindedToken, unblindSignature } = await import(
    "@/lib/blindToken"
  );
  const { publicKey } = await call<{ publicKey: string }>(
    `/api/surveys/${surveyId}/key`,
    ANONYMOUS
  );
  const blinded = saved?.blinded ?? (await createBlindedToken(publicKey));
  saveProgress(surveyId, userId, { step: "signing", blinded });

  try {
    const { blindSignature } = await call<{ blindSignature: string }>(
      `/api/surveys/${surveyId}/sign`,
      post({ blinded: blinded.blinded }) // sent with the login cookie
    );
    const ready: Progress = {
      step: "ready",
      token: blinded.token,
      signature: await unblindSignature(publicKey, blinded, blindSignature),
      answers: {},
    };
    saveProgress(surveyId, userId, ready);
    return ready;
  } catch (error) {
    // 409: another token was already signed, so this one is useless. Remove it,
    // unless another tab has saved something newer.
    if (error instanceof SurveyError && error.status === 409) {
      const now = loadProgress(surveyId, userId);
      if (now?.step === "ready") return now;
      if (now?.step === "signing" && now.blinded.blinded === blinded.blinded) {
        saveProgress(surveyId, userId, null);
      }
    }
    throw error;
  }
}

/** Step 4: send the answers without any login details. */
export async function sendAnswers(
  surveyId: string,
  { token, signature, answers }: Extract<Progress, { step: "ready" }>
): Promise<void> {
  try {
    await call(`/api/surveys/${surveyId}/responses`, {
      ...ANONYMOUS,
      ...post({ token, signature, answers }),
    });
  } catch (error) {
    // Only this browser knows the token, so "already used" means an earlier
    // try did arrive and only the reply was lost.
    if (error instanceof SurveyError && error.status === 409) return;
    throw error;
  }
}

/** A random wait, so that sending does not directly follow a click. */
export function randomWaitMs(): number {
  const [value] = crypto.getRandomValues(new Uint32Array(1));
  return 5_000 + (value % 25_001); // 5 to 30 seconds
}
