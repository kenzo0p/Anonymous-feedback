import type {
  AiSummary,
  SurveyQuestion,
  SurveyStatus,
} from "@/model/Survey.model";

/** Survey shapes the API sends to the browser. */
export interface SurveySummary {
  id: string;
  title: string;
  state: SurveyStatus;
  closesAt: string;
  invited: number;
}

export interface OwnerSurvey {
  id: string;
  title: string;
  state: SurveyStatus;
  closesAt: string;
  questions: SurveyQuestion[];
  allowedEmails: string[];
}

export interface ParticipantSurvey extends SurveySummary {
  questions: SurveyQuestion[];
}

export type QuestionResult = Pick<SurveyQuestion, "id" | "text"> &
  (
    | { type: "rating"; counts: number[]; average: number } // counts for 1 to 5
    | { type: "text"; answers: string[] }
  );

export interface SurveyResults {
  title: string;
  responses: number;
  questions: QuestionResult[];
}

/** The saved AI summary, or why there cannot be one. */
export interface AiState {
  summary: AiSummary | null;
  blockedReason: string | null;
}
