import { Schema, model } from "mongoose";
import { ISalesRecord } from "./sales.interface";

const SalesRecordSchema = new Schema<ISalesRecord>(
  {
    company: {
      type: String,
      enum: ["logistics", "software"],
      required: true,
    },
    date: { type: String, required: true },
    customer: { type: String, required: true, trim: true },
    serviceType: { type: String, trim: true },
    vehicleCount: { type: Number, min: 0 },
    laborCount: { type: Number, min: 0 },
    equipmentCount: { type: Number, min: 0 },
    offer: { type: Number, min: 0 },
    costing: { type: Number, min: 0 },
    amount: { type: Number, min: 0 },
    sourceSheet: { type: String, trim: true },
    sourceKey: { type: String, unique: true, sparse: true },
  },
  {
    timestamps: true,
    versionKey: false,
  },
);

SalesRecordSchema.index({ date: 1, company: 1, customer: 1 });

export const SalesRecord = model<ISalesRecord>(
  "SalesRecord",
  SalesRecordSchema,
);
