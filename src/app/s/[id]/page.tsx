"use client";
import { useParams } from "next/navigation";
import axios, { AxiosError } from "axios";
import { signOut } from "next-auth/react";
import useSWR from "swr";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { apiErrorMessage } from "@/lib/apiError";
import type { ParticipantSurvey } from "@/types/survey";

const fetchSurvey = (url: string) =>
  axios.get<{ survey: ParticipantSurvey }>(url).then((res) => res.data.survey);

export default function TakeSurveyPage() {
  const { id } = useParams<{ id: string }>();
  const { data: survey, error } = useSWR(
    `/api/surveys/${id}/participate`,
    fetchSurvey,
    { shouldRetryOnError: false }
  );

  if (error) {
    const status = error instanceof AxiosError ? error.response?.status : 0;
    return (
      <div className="mx-auto max-w-md px-4 py-24 text-center">
        <h1 className="text-2xl font-bold tracking-tight">
          {status === 404 ? "Survey not found" : "You can't open this survey"}
        </h1>
        <p role="alert" className="mt-2 text-sm text-muted-foreground">
          {status === 404
            ? "Check the link, and make sure you signed in with the email that was invited."
            : apiErrorMessage(error)}
        </p>
        <Button
          className="mt-6"
          onClick={() =>
            signOut({
              callbackUrl: `/sign-in?callbackUrl=${encodeURIComponent(`/s/${id}`)}`,
            })
          }
        >
          Sign in with another account
        </Button>
      </div>
    );
  }
  if (!survey) {
    return <Loader2 className="mx-auto my-24 h-5 w-5 animate-spin" />;
  }

  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-12 sm:px-6">
      <span className="eyebrow">Private survey</span>
      <h1 className="mt-3 break-words text-3xl font-bold tracking-tight">
        {survey.title}
      </h1>
      <p className="mt-2 text-sm text-muted-foreground">
        {survey.invited} people were invited.
      </p>
      {survey.state === "closed" ? (
        <p className="mt-8 rounded-xl border border-dashed border-border p-8 text-center text-sm">
          This survey is closed.
        </p>
      ) : (
        <>
          <ol className="mt-8 list-decimal space-y-3 pl-5">
            {survey.questions.map((q) => (
              <li key={q.id} className="break-words">
                {q.text}
              </li>
            ))}
          </ol>
          <p className="mt-8 rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
            Answering is not available yet.
          </p>
        </>
      )}
    </div>
  );
}
