"use client";
import { useState } from "react";
import axios from "axios";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { apiErrorMessage } from "@/lib/apiError";
import {
  MAX_PARTICIPANTS,
  MAX_QUESTIONS,
  MIN_PARTICIPANTS,
  surveyDraftSchema,
} from "@/schemas/surveySchema";
import type { OwnerSurvey } from "@/types/survey";

type EditorQuestion = { type: "rating" | "text"; text: string };

/** Date input value in the person's own time zone (YYYY-MM-DDTHH:mm). */
function toLocalInput(iso: string): string {
  const date = new Date(iso);
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}

export default function SurveyEditor({
  survey,
  onEdit,
  onSaved,
}: {
  survey?: OwnerSurvey;
  onEdit?: () => void;
  onSaved: (survey: OwnerSurvey) => void;
}) {
  const [title, setTitle] = useState(survey?.title ?? "");
  const [questions, setQuestions] = useState<EditorQuestion[]>(
    survey?.questions.map(({ type, text }) => ({ type, text })) ?? [
      { type: "rating", text: "" },
    ]
  );
  const [closesAt, setClosesAt] = useState(
    survey ? toLocalInput(survey.closesAt) : ""
  );
  const [emails, setEmails] = useState(survey?.allowedEmails.join("\n") ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const allowedEmails = emails.split(/[\s,;]+/).filter(Boolean);

  const changeQuestion = (index: number, change: Partial<EditorQuestion>) =>
    setQuestions((all) =>
      all.map((q, i) => (i === index ? { ...q, ...change } : q))
    );

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    const body = {
      title,
      questions,
      closesAt: closesAt ? new Date(closesAt).toISOString() : "",
      allowedEmails,
    };
    // The server repeats this check; doing it here just answers faster.
    const checked = surveyDraftSchema.safeParse(body);
    if (!checked.success) {
      setError(checked.error.issues[0]?.message ?? "Please check the form.");
      return;
    }
    setError("");
    setSaving(true);
    try {
      const res = survey
        ? await axios.patch<{ survey: OwnerSurvey }>(
            `/api/surveys/${survey.id}`,
            body
          )
        : await axios.post<{ survey: OwnerSurvey }>("/api/surveys", body);
      onSaved(res.data.survey);
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={save}
      onChange={onEdit}
      className="space-y-8"
      noValidate
    >
      <div className="space-y-2">
        <Label htmlFor="title">Title</Label>
        <Input
          id="title"
          value={title}
          maxLength={120}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Course feedback"
        />
      </div>

      <fieldset className="space-y-3">
        <legend className="text-sm font-medium">
          Questions ({questions.length}/{MAX_QUESTIONS})
        </legend>
        {questions.map((question, index) => (
          <div
            key={index}
            className="flex flex-col gap-2 rounded-xl border border-border p-4 sm:flex-row"
          >
            <select
              value={question.type}
              aria-label={`Question ${index + 1} type`}
              onChange={(e) =>
                changeQuestion(index, {
                  type: e.target.value as EditorQuestion["type"],
                })
              }
              className="h-9 rounded-md border border-input bg-background px-3 text-sm focus:outline-none focus:ring-1 focus:ring-ring"
            >
              <option value="rating">Rating (1–5)</option>
              <option value="text">Text</option>
            </select>
            <Input
              value={question.text}
              maxLength={300}
              aria-label={`Question ${index + 1}`}
              placeholder="What would you like to ask?"
              onChange={(e) => changeQuestion(index, { text: e.target.value })}
            />
            {questions.length > 1 && (
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="shrink-0"
                aria-label={`Remove question ${index + 1}`}
                onClick={() => {
                  setQuestions((all) => all.filter((_, i) => i !== index));
                  onEdit?.();
                }}
              >
                <Trash2 />
              </Button>
            )}
          </div>
        ))}
        {questions.length < MAX_QUESTIONS && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              setQuestions((all) => [...all, { type: "text", text: "" }]);
              onEdit?.();
            }}
          >
            <Plus /> Add question
          </Button>
        )}
      </fieldset>

      <div className="space-y-2">
        <Label htmlFor="closesAt">Closes at (your local time)</Label>
        <Input
          id="closesAt"
          type="datetime-local"
          className="sm:w-64"
          value={closesAt}
          onChange={(e) => setClosesAt(e.target.value)}
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="emails">
          Allowed emails ({allowedEmails.length}/{MAX_PARTICIPANTS})
        </Label>
        <Textarea
          id="emails"
          rows={6}
          value={emails}
          onChange={(e) => setEmails(e.target.value)}
          placeholder={"asha@college.edu\nravi@college.edu"}
        />
        <p className="text-sm text-muted-foreground">
          One per line, or separated by commas. You need at least{" "}
          {MIN_PARTICIPANTS} to open the survey.
        </p>
      </div>

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <Button type="submit" disabled={saving}>
        {saving && <Loader2 className="animate-spin" />}
        Save draft
      </Button>
    </form>
  );
}
