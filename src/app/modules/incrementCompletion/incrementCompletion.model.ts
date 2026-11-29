import mongoose, { Schema, Types } from "mongoose";

export interface IIncrementCompletion {
  employee_id: Types.ObjectId;
  scheduled_date: string;
  effective_date: string;
}

const incrementCompletionSchema = new Schema<IIncrementCompletion>(
  {
    employee_id: {
      type: Schema.Types.ObjectId,
      ref: "Employee",
      required: true,
    },
    scheduled_date: { type: String, required: true },
    effective_date: { type: String, required: true },
  },
  { timestamps: true }
);

incrementCompletionSchema.index(
  { employee_id: 1, scheduled_date: 1 },
  { unique: true }
);

export const IncrementCompletion = mongoose.model<IIncrementCompletion>(
  "IncrementCompletion",
  incrementCompletionSchema
);
