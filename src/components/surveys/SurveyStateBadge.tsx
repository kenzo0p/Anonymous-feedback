import type { SurveyStatus } from "@/model/Survey.model";

const LABELS: Record<SurveyStatus, string> = {
  draft: "Draft",
  open: "Open",
  closed: "Closed",
};

export default function SurveyStateBadge({ state }: { state: SurveyStatus }) {
  return (
    <span
      className={`rounded-full px-2 py-0.5 font-mono text-xs font-medium ${
        state === "open"
          ? "bg-brand text-brand-foreground"
          : "bg-muted text-muted-foreground"
      }`}
    >
      {LABELS[state]}
    </span>
  );
}
