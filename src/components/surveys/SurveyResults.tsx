"use client";
import axios, { AxiosError } from "axios";
import useSWR from "swr";
import { Download, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import AiSummarySection from "@/components/surveys/AiSummarySection";
import { apiErrorMessage } from "@/lib/apiError";
import type { AiState, SurveyResults as Results } from "@/types/survey";

/** null means "still locked", which is a normal answer and not an error. */
const fetchResults = (url: string) =>
  axios
    .get<{ results: Results; ai: AiState }>(url)
    .then((res) => res.data)
    .catch((error) => {
      if (error instanceof AxiosError && error.response?.status === 403) {
        return null;
      }
      throw error;
    });

function RatingResult({ counts, average }: { counts: number[]; average: number }) {
  const total = counts.reduce((sum, count) => sum + count, 0);
  return (
    <>
      <p className="mt-2 text-sm text-muted-foreground">
        Average {average.toFixed(1)} out of 5
      </p>
      <ul className="mt-3 space-y-2 text-sm">
        {counts.map((count, i) => (
          <li key={i} className="flex items-center gap-3">
            <span className="w-3 shrink-0">{i + 1}</span>
            <span aria-hidden className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
              <span
                className="block h-full rounded-full bg-foreground"
                style={{ width: `${(count / total) * 100}%` }}
              />
            </span>
            <span className="shrink-0 text-right text-muted-foreground">
              {count} {count === 1 ? "person" : "people"}
            </span>
          </li>
        ))}
      </ul>
    </>
  );
}

export default function SurveyResults({ surveyId }: { surveyId: string }) {
  const url = `/api/surveys/${surveyId}/results`;
  const { data, error, mutate } = useSWR(url, fetchResults, {
    revalidateOnFocus: false,
    refreshInterval: (latest) => (latest === null ? 30_000 : 0),
  });

  return (
    <section>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-semibold">Results</h2>
        {data && (
          <Button asChild variant="outline" size="sm">
            <a href={`${url}/export`} download>
              <Download /> Download CSV
            </a>
          </Button>
        )}
      </div>

      {error ? (
        <p role="alert" className="mt-3 text-sm text-destructive">
          {apiErrorMessage(error)}
        </p>
      ) : data === undefined ? (
        <Loader2 className="mx-auto my-8 h-5 w-5 animate-spin" />
      ) : data === null ? (
        <div
          role="status"
          className="mt-3 rounded-xl border border-dashed border-border p-6 text-center text-sm"
        >
          <p>Results are not available yet.</p>
          <p className="mt-2 text-muted-foreground">
            To protect the people who answer, results appear about a minute
            after a survey closes, and only if at least 5 people answered.
          </p>
        </div>
      ) : (
        <>
          <p className="mt-2 text-sm text-muted-foreground">
            {data.results.responses} responses. Answers are in random order, mixed
            separately for each question.
          </p>
          <div className="mt-6">
            <AiSummarySection
              surveyId={surveyId}
              ai={data.ai}
              onCreated={() => mutate()}
            />
          </div>
          <ol className="mt-8 space-y-8">
            {data.results.questions.map((q, index) => (
              <li key={q.id}>
                <h3 className="break-words font-medium">
                  {index + 1}. {q.text}
                </h3>
                {q.type === "rating" ? (
                  <RatingResult counts={q.counts} average={q.average} />
                ) : q.answers.length === 0 ? (
                  <p className="mt-2 text-sm text-muted-foreground">
                    Nobody answered this question.
                  </p>
                ) : (
                  <ul className="mt-3 space-y-2">
                    {q.answers.map((answer, i) => (
                      <li
                        key={i}
                        className="whitespace-pre-wrap break-words rounded-xl border border-border p-4 text-sm"
                      >
                        {answer}
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ol>
        </>
      )}
    </section>
  );
}
