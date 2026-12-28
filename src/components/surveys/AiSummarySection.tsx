"use client";
import { useState } from "react";
import axios from "axios";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { apiErrorMessage } from "@/lib/apiError";
import type { AiState } from "@/types/survey";

export default function AiSummarySection({
  surveyId,
  ai,
  onCreated,
}: {
  surveyId: string;
  ai: AiState;
  onCreated: () => Promise<unknown>;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { summary, blockedReason } = ai;

  const create = async () => {
    setBusy(true);
    setError("");
    try {
      await axios.post(`/api/surveys/${surveyId}/summary`);
      await onCreated();
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="rounded-xl border border-border p-6">
      <h3 className="font-semibold">
        AI summary{summary?.isSample && " (sample, not made by AI)"}
      </h3>
      {summary ? (
        <>
          <p className="mt-2 text-sm text-muted-foreground">
            The AI can group answers wrongly, or be misled by what someone
            wrote. Check it against the answers below. Only themes from at least
            3 people are shown.
            {summary.shortened &&
              " Long answers were shortened before they were sent to the AI."}
          </p>
          {summary.themes.length === 0 ? (
            <p className="mt-4 text-sm">No theme came from at least 3 people.</p>
          ) : (
            <ul className="mt-4 space-y-4 text-sm">
              {summary.themes.map((theme, i) => (
                <li key={i} className="break-words">
                  <p className="font-medium">
                    {theme.title}{" "}
                    <span className="font-normal text-muted-foreground">
                      ({theme.people} people)
                    </span>
                  </p>
                  <p className="mt-1 text-muted-foreground">
                    Suggested action: {theme.action}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </>
      ) : blockedReason ? (
        <p className="mt-2 text-sm text-muted-foreground">{blockedReason}</p>
      ) : (
        <div className="mt-2 space-y-4 text-sm">
          <p className="text-muted-foreground">
            This sends the text answers to OpenAI to find common themes. Emails,
            phone numbers and names we recognise are removed first. You can
            create one summary per survey.
          </p>
          {error && (
            <p role="alert" className="text-destructive">
              {error}
            </p>
          )}
          <Button onClick={create} disabled={busy}>
            {busy && <Loader2 className="animate-spin" />}
            {busy ? "Creating summary…" : "Create AI summary"}
          </Button>
        </div>
      )}
    </section>
  );
}
