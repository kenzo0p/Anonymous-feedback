"use client";
import Link from "next/link";
import axios from "axios";
import useSWR from "swr";
import { Loader2, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import SurveyStateBadge from "@/components/surveys/SurveyStateBadge";
import { apiErrorMessage } from "@/lib/apiError";
import type { SurveySummary } from "@/types/survey";

const fetchSurveys = (url: string) =>
  axios.get<{ surveys: SurveySummary[] }>(url).then((res) => res.data.surveys);

export default function SurveysPage() {
  const { data: surveys, error } = useSWR("/api/surveys", fetchSurveys);

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-12 sm:px-6">
      <div className="mb-8 flex items-end justify-between gap-4">
        <div>
          <span className="eyebrow">Private feedback</span>
          <h1 className="mt-3 text-3xl font-bold tracking-tight">Surveys</h1>
        </div>
        <Button asChild>
          <Link href="/surveys/new">
            <Plus /> New survey
          </Link>
        </Button>
      </div>

      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {apiErrorMessage(error)}
        </p>
      ) : !surveys ? (
        <Loader2 className="mx-auto my-16 h-5 w-5 animate-spin text-muted-foreground" />
      ) : surveys.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border py-16 text-center text-sm text-muted-foreground">
          No surveys yet.
        </div>
      ) : (
        <ul className="space-y-3">
          {surveys.map((survey) => (
            <li key={survey.id}>
              <Link
                href={`/surveys/${survey.id}`}
                className="block rounded-xl border border-border bg-card p-5 transition-colors hover:border-foreground/20"
              >
                <div className="flex items-center justify-between gap-3">
                  <h2 className="min-w-0 break-words font-semibold">
                    {survey.title}
                  </h2>
                  <SurveyStateBadge state={survey.state} />
                </div>
                <p className="mt-1 text-sm text-muted-foreground">
                  {survey.invited} invited · closing time{" "}
                  {new Date(survey.closesAt).toLocaleString()}
                </p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
