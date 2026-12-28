"use client";
import { useState } from "react";
import { useParams, useRouter } from "next/navigation";
import axios from "axios";
import useSWR from "swr";
import { Copy, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import SurveyEditor from "@/components/surveys/SurveyEditor";
import SurveyResults from "@/components/surveys/SurveyResults";
import SurveyStateBadge from "@/components/surveys/SurveyStateBadge";
import { useToast } from "@/hooks/use-toast";
import { apiErrorMessage } from "@/lib/apiError";
import type { OwnerSurvey } from "@/types/survey";

const fetchSurvey = (url: string) =>
  axios.get<{ survey: OwnerSurvey }>(url).then((res) => res.data.survey);

function ConfirmButton({
  label,
  title,
  description,
  variant,
  disabled,
  onConfirm,
}: {
  label: string;
  title: string;
  description: string;
  variant?: "default" | "outline";
  disabled?: boolean;
  onConfirm: () => void;
}) {
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button variant={variant} disabled={disabled}>
          {label}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction onClick={onConfirm}>{label}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export default function ManageSurveyPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);
  const [unsaved, setUnsaved] = useState(false);
  // No refetch on focus: it could replace a draft while it is being edited.
  const { data: survey, error, mutate } = useSWR(
    `/api/surveys/${id}`,
    fetchSurvey,
    { revalidateOnFocus: false }
  );

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    try {
      await action();
    } catch (err) {
      toast({
        title: "Error",
        description: apiErrorMessage(err),
        variant: "destructive",
      });
    } finally {
      setBusy(false);
    }
  };

  const change = (step: "open" | "close") =>
    run(async () => {
      const res = await axios.post<{ survey: OwnerSurvey; message: string }>(
        `/api/surveys/${id}/${step}`
      );
      await mutate(res.data.survey, { revalidate: false });
      toast({ title: res.data.message });
    });

  const deleteDraft = () =>
    run(async () => {
      await axios.delete(`/api/surveys/${id}`);
      toast({ title: "Draft deleted" });
      router.replace("/surveys");
    });

  const copyLink = () =>
    run(async () => {
      await navigator.clipboard.writeText(`${window.location.origin}/s/${id}`);
      toast({ title: "Link copied" });
    });

  if (error) {
    return (
      <p role="alert" className="mx-auto px-4 py-24 text-muted-foreground">
        {apiErrorMessage(error)}
      </p>
    );
  }
  if (!survey) {
    return <Loader2 className="mx-auto my-24 h-5 w-5 animate-spin" />;
  }

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-12 sm:px-6">
      <div className="mb-8">
        <SurveyStateBadge state={survey.state} />
        <h1 className="mt-3 break-words text-3xl font-bold tracking-tight">
          {survey.title}
        </h1>
      </div>

      {survey.state === "draft" ? (
        <>
          <SurveyEditor
            survey={survey}
            onEdit={() => setUnsaved(true)}
            onSaved={(saved) => {
              setUnsaved(false);
              mutate(saved, { revalidate: false });
              toast({ title: "Draft saved" });
            }}
          />
          <div className="mt-10 flex flex-wrap gap-2 border-t border-border pt-6">
            <ConfirmButton
              label="Open survey"
              title="Open this survey?"
              description="The questions, closing time and email list can't be changed afterwards."
              disabled={busy || unsaved}
              onConfirm={() => change("open")}
            />
            <ConfirmButton
              label="Delete draft"
              variant="outline"
              title="Delete this draft?"
              description="This can't be undone."
              disabled={busy}
              onConfirm={deleteDraft}
            />
            {unsaved && (
              <p className="w-full text-sm text-muted-foreground">
                Save your changes before opening the survey.
              </p>
            )}
          </div>
        </>
      ) : (
        <div className="space-y-8">
          <p className="text-sm text-muted-foreground">
            Closing time {new Date(survey.closesAt).toLocaleString()} ·{" "}
            {survey.allowedEmails.length} invited
          </p>
          {survey.state === "open" && (
            <div className="flex flex-wrap gap-2">
              <Button onClick={copyLink} disabled={busy}>
                <Copy /> Copy survey link
              </Button>
              <ConfirmButton
                label="Close survey"
                variant="outline"
                title="Close this survey now?"
                description="A closed survey can't be opened again."
                disabled={busy}
                onConfirm={() => change("close")}
              />
            </div>
          )}
          <SurveyResults key={survey.state} surveyId={survey.id} />
          <section>
            <h2 className="font-semibold">Questions</h2>
            <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm">
              {survey.questions.map((q) => (
                <li key={q.id} className="break-words">
                  {q.text}{" "}
                  <span className="text-muted-foreground">
                    ({q.type === "rating" ? "rating 1–5" : "text"})
                  </span>
                </li>
              ))}
            </ol>
          </section>
          <section>
            <h2 className="font-semibold">Allowed emails</h2>
            <ul className="mt-3 space-y-1 text-sm text-muted-foreground">
              {survey.allowedEmails.map((email) => (
                <li key={email} className="break-all">
                  {email}
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}
    </div>
  );
}
