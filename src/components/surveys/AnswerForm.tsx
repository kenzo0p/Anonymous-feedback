"use client";
import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { Loading } from "@/components/surveys/LoadState";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  getSignedToken,
  loadProgress,
  randomWaitMs,
  saveProgress,
  sendAnswers,
  type Answers,
  type Progress,
} from "@/lib/surveyClient";
import type { ParticipantSurvey } from "@/types/survey";

const MAX_ANSWER_LENGTH = 1000;

const Notice = ({ children }: { children: React.ReactNode }) => (
  <p
    role="status"
    className="mt-8 rounded-xl border border-dashed border-border p-8 text-center text-sm"
  >
    {children}
  </p>
);

export default function AnswerForm({
  survey,
  userId,
}: {
  survey: ParticipantSurvey;
  userId: string;
}) {
  const [progress, setProgress] = useState<Progress | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState<"start" | "wait" | "send" | null>(null);
  const [savedForLater, setSavedForLater] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    setProgress(loadProgress(survey.id, userId));
    setLoaded(true);
  }, [survey.id, userId]);

  // After the random wait, send. Leaving the page cancels it, and the answers
  // stay saved in this browser.
  useEffect(() => {
    if (busy !== "wait" || progress?.step !== "ready") return;
    const timer = setTimeout(async () => {
      setBusy("send");
      try {
        await sendAnswers(survey.id, progress);
        // Forget the token: it is the only link between this browser and the
        // saved response.
        saveProgress(survey.id, userId, { step: "sent" });
        setProgress({ step: "sent" });
      } catch (err) {
        setError((err as Error).message);
      } finally {
        setBusy(null);
      }
    }, randomWaitMs());
    return () => clearTimeout(timer);
  }, [busy, progress, survey.id, userId]);

  const start = async () => {
    setBusy("start");
    setError("");
    try {
      setProgress(await getSignedToken(survey.id, userId));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(null);
    }
  };

  if (!loaded) return <Loading />;
  if (progress?.step === "sent") {
    return <Notice>Your response was sent. Thank you!</Notice>;
  }

  const alert = error && (
    <p role="alert" className="text-sm text-destructive">
      {error}
    </p>
  );

  if (progress?.step !== "ready") {
    return (
      <div className="mt-8 space-y-4 rounded-xl border border-border p-6 text-sm">
        <h2 className="font-semibold">Before you start</h2>
        <h3 className="font-medium">What is private</h3>
        <ul className="list-disc space-y-2 pl-5 text-muted-foreground">
          <li>
            Your answers are saved without your name, email, IP address or the
            time. We only record that you started.
          </li>
          <li>
            The survey owner sees nothing until the survey has closed and at
            least 5 people have answered. Until then, they can&apos;t see how
            many people answered.
          </li>
          <li>
            Answers are shown in random order, mixed separately for each
            question.
          </li>
        </ul>
        <h3 className="font-medium">What is not private</h3>
        <ul className="list-disc space-y-2 pl-5 text-muted-foreground">
          <li>
            The owner reads exactly what you write, so your style or details
            could give you away. Leave out names and personal details.
          </li>
          {survey.questions.some((q) => q.type === "text") && (
            <li>
              The owner can have your text answers summarised by an AI. We then
              send the text to OpenAI, which may keep it for up to 30 days. We
              first remove emails, phone numbers and names we recognise, but
              some can be missed.
            </li>
          )}
          <li>
            The owner chose who to invite. We can&apos;t check that everyone on
            the list is a real, separate person.
          </li>
          <li>
            If everyone gives the same rating, the owner knows what you chose.
          </li>
        </ul>
        <p className="text-muted-foreground">
          You can answer once, and only in this browser. If you clear its data
          before sending, you can&apos;t start again.
        </p>
        {alert}
        <Button onClick={start} disabled={busy !== null}>
          {busy && <Loader2 className="animate-spin" />}
          Start survey
        </Button>
      </div>
    );
  }

  const { answers } = progress;
  const setAnswer = (questionId: string, value: number | string) => {
    const next: Answers = { ...answers, [questionId]: value };
    const updated = { ...progress, answers: next };
    saveProgress(survey.id, userId, updated);
    setProgress(updated);
    setSavedForLater(false);
  };

  const send = (event: React.FormEvent) => {
    event.preventDefault();
    const missing = survey.questions.some(
      (q) => q.type === "rating" && answers[q.id] === undefined
    );
    const empty = !Object.values(answers).some((a) => String(a).trim());
    if (missing || empty) {
      setError(
        missing
          ? "Please choose a rating for every rating question."
          : "Please answer at least one question."
      );
      return;
    }
    setError("");
    setSavedForLater(false);
    setBusy("wait");
  };

  return (
    <form onSubmit={send} className="mt-8 space-y-8" noValidate>
      <fieldset disabled={busy !== null} className="space-y-8">
        <legend className="sr-only">Survey questions</legend>
        {survey.questions.map((q, index) =>
          q.type === "rating" ? (
            <fieldset key={q.id}>
              <legend className="break-words font-medium">
                {index + 1}. {q.text}
              </legend>
              <div className="mt-3 flex gap-2">
                {[1, 2, 3, 4, 5].map((value) => (
                  <label
                    key={value}
                    className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-md border border-input text-sm focus-within:ring-1 focus-within:ring-ring has-[:checked]:bg-primary has-[:checked]:text-primary-foreground"
                  >
                    <input
                      type="radio"
                      className="sr-only"
                      name={q.id}
                      value={value}
                      checked={answers[q.id] === value}
                      onChange={() => setAnswer(q.id, value)}
                    />
                    {value}
                  </label>
                ))}
              </div>
              <p className="mt-2 text-xs text-muted-foreground">
                1 is the lowest, 5 is the highest.
              </p>
            </fieldset>
          ) : (
            <div key={q.id} className="space-y-3">
              <Label htmlFor={q.id} className="break-words text-base">
                {index + 1}. {q.text}{" "}
                <span className="font-normal text-muted-foreground">
                  (optional)
                </span>
              </Label>
              <Textarea
                id={q.id}
                rows={4}
                maxLength={MAX_ANSWER_LENGTH}
                value={String(answers[q.id] ?? "")}
                onChange={(e) => setAnswer(q.id, e.target.value)}
              />
            </div>
          )
        )}
      </fieldset>

      {alert}
      <div className="space-y-3">
        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={busy !== null}>
            {busy && <Loader2 className="animate-spin" />}
            {busy ? "Sending…" : "Send answers"}
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={busy !== null}
            onClick={() => setSavedForLater(true)}
          >
            Send later
          </Button>
        </div>
        <p role="status" className="text-sm text-muted-foreground">
          {busy
            ? "Waiting a random 5 to 30 seconds before sending. Please keep this page open."
            : savedForLater
              ? `Saved in this browser, but not sent. Come back here and send it before ${new Date(survey.closesAt).toLocaleString()}.`
              : "Sending later makes it harder to match the time you signed in with the time your answers arrive."}
        </p>
      </div>
    </form>
  );
}
