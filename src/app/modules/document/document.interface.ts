import { Types } from "mongoose";

export const DOCUMENT_TYPES = ["nid", "certificate", "contract", "other"] as const;

export type DocumentType = (typeof DOCUMENT_TYPES)[number];

export interface IEmployeeDocument {
  employee: Types.ObjectId;
  documentType: DocumentType;
  documentName: string;
  fileData: Buffer;
  originalFileName: string;
  mimeType: string;
  fileSize: number;
  uploadDate: Date;
  expiryDate?: Date;
  uploadedBy?: Types.ObjectId;
}
