"use client";
import { useRouter } from "next/navigation";
import SurveyEditor from "@/components/surveys/SurveyEditor";

export default function NewSurveyPage() {
  const router = useRouter();
  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-12 sm:px-6">
      <span className="eyebrow">Private feedback</span>
      <h1 className="mb-8 mt-3 text-3xl font-bold tracking-tight">New survey</h1>
      <SurveyEditor onSaved={(survey) => router.replace(`/surveys/${survey.id}`)} />
    </div>
  );
}
