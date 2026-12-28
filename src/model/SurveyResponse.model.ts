import mongoose, { Schema } from "mongoose";

export interface SurveyAnswer {
  questionId: string;
  value: number | string;
}

export interface SurveyResponse {
  _id: string;
  survey: mongoose.Types.ObjectId;
  answers: SurveyAnswer[];
}

/**
 * One anonymous response. Never add a user, email, IP, user agent or time.
 *
 * `_id` is the hash of the spent token. A normal MongoDB id would contain the
 * time it was created; this one is random. MongoDB also refuses two records
 * with the same _id, which is what stops a token being used twice.
 */
const surveyResponseSchema = new Schema<SurveyResponse>(
  {
    _id: { type: String, required: true },
    survey: { type: Schema.Types.ObjectId, ref: "Survey", required: true, index: true },
    answers: [
      {
        _id: false,
        questionId: { type: String, required: true },
        value: { type: Schema.Types.Mixed },
      },
    ],
  },
  { timestamps: false, versionKey: false }
);

const SurveyResponseModel =
  (mongoose.models.SurveyResponse as mongoose.Model<SurveyResponse>) ||
  mongoose.model<SurveyResponse>("SurveyResponse", surveyResponseSchema);

export default SurveyResponseModel;
