import mongoose, { Schema, Document } from "mongoose";

export type SurveyStatus = "draft" | "open" | "closed";

export interface SurveyQuestion {
  id: string;
  type: "rating" | "text";
  text: string;
}

export interface SurveyParticipant {
  email: string; // always lowercase
  /**
   * Hash of the blinded token we signed for this person. It shows that they
   * got a token, but cannot be matched to a response.
   */
  issuedFor?: string;
}

/** The saved AI summary. `people` is counted by our code, not by the AI. */
export interface AiSummary {
  themes: { title: string; action: string; people: number }[];
  shortened: boolean; // very long answers were cut before sending
  isSample: boolean; // made by the mock provider
}

export interface Survey extends Document {
  owner: mongoose.Types.ObjectId;
  title: string;
  questions: SurveyQuestion[];
  closesAt: Date;
  status: SurveyStatus;
  participants: SurveyParticipant[];
  publicKey?: string; // both keys are created when the survey opens
  encryptedPrivateKey?: string;
  /** Participants were told that their text goes to an AI provider. */
  aiNotice?: boolean;
  summary?: AiSummary;
  summaryStartedAt?: Date; // set only while a summary is being created
  createdAt: Date;
  updatedAt: Date;
}

// The email list lives inside the survey so that one atomic update can check
// "still a draft" or "still open" and change the list at the same time.
const surveySchema: Schema<Survey> = new Schema(
  {
    owner: { type: Schema.Types.ObjectId, ref: "User", required: true },
    title: { type: String, required: true },
    questions: [
      {
        _id: false,
        id: { type: String, required: true },
        type: { type: String, enum: ["rating", "text"], required: true },
        text: { type: String, required: true },
      },
    ],
    closesAt: { type: Date, required: true },
    status: {
      type: String,
      enum: ["draft", "open", "closed"],
      default: "draft",
      required: true,
    },
    participants: [
      {
        _id: false,
        email: { type: String, required: true },
        issuedFor: { type: String },
      },
    ],
    publicKey: { type: String },
    // Left out of every query unless asked for by name.
    encryptedPrivateKey: { type: String, select: false },
    aiNotice: { type: Boolean },
    summary: {
      type: new Schema<AiSummary>(
        {
          themes: [
            {
              _id: false,
              title: { type: String, required: true },
              action: { type: String, required: true },
              people: { type: Number, required: true },
            },
          ],
          shortened: { type: Boolean, required: true },
          isSample: { type: Boolean, required: true },
        },
        { _id: false }
      ),
    },
    summaryStartedAt: { type: Date },
  },
  { timestamps: true }
);

surveySchema.index({ owner: 1, createdAt: -1 });

const SurveyModel =
  (mongoose.models.Survey as mongoose.Model<Survey>) ||
  mongoose.model<Survey>("Survey", surveySchema);

export default SurveyModel;
