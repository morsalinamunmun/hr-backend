import { model, Schema } from "mongoose";
import { DOCUMENT_TYPES, IEmployeeDocument } from "./document.interface";

const EmployeeDocumentSchema = new Schema<IEmployeeDocument>(
  {
    employee: {
      type: Schema.Types.ObjectId,
      ref: "Employee",
      required: true,
    },
    documentType: {
      type: String,
      enum: DOCUMENT_TYPES,
      required: true,
    },
    documentName: {
      type: String,
      required: true,
      trim: true,
    },
    fileData: {
      type: Buffer,
      required: true,
      select: false,
    },
    originalFileName: {
      type: String,
      required: true,
    },
    mimeType: {
      type: String,
      required: true,
    },
    fileSize: {
      type: Number,
      required: true,
    },
    uploadDate: {
      type: Date,
      default: Date.now,
    },
    expiryDate: Date,
    uploadedBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
    },
  },
  {
    timestamps: true,
    versionKey: false,
  },
);

EmployeeDocumentSchema.index({ employee: 1, createdAt: -1 });

export const EmployeeDocument = model<IEmployeeDocument>(
  "EmployeeDocument",
  EmployeeDocumentSchema,
);
