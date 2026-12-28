import type { SurveyQuestion, SurveyStatus } from "@/model/Survey.model";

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
