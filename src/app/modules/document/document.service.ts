import httpStatus from "http-status-codes";
import { Types } from "mongoose";
import path from "path";
import AppError from "../../errorHelpers/AppError";
import { Employee } from "../employee/employee.model";
import { DOCUMENT_TYPES, DocumentType } from "./document.interface";
import { EmployeeDocument } from "./document.model";

const getAllDocuments = async () =>
  EmployeeDocument.find()
    .select("-fileData")
    .populate("employee", "employee_name employee_id")
    .sort({ uploadDate: -1, createdAt: -1 })
    .lean();

const createDocument = async (
  payload: Record<string, unknown>,
  file: Express.Multer.File | undefined,
  userId: string,
) => {
  if (!file) {
    throw new AppError(httpStatus.BAD_REQUEST, "A document file is required");
  }

  const employeeId = String(payload.employeeId || "");
  if (!Types.ObjectId.isValid(employeeId)) {
    throw new AppError(httpStatus.BAD_REQUEST, "Select a valid employee");
  }

  const employee = await Employee.findById(employeeId).select("_id");
  if (!employee) {
    throw new AppError(httpStatus.NOT_FOUND, "Employee not found");
  }

  const documentType = String(payload.documentType || "");
  if (!DOCUMENT_TYPES.includes(documentType as DocumentType)) {
    throw new AppError(httpStatus.BAD_REQUEST, "Invalid document type");
  }

  const documentName = String(payload.documentName || "").trim();
  if (!documentName) {
    throw new AppError(httpStatus.BAD_REQUEST, "Document name is required");
  }

  const expiryDateValue = String(payload.expiryDate || "");
  const expiryDate = expiryDateValue ? new Date(expiryDateValue) : undefined;
  if (expiryDate && Number.isNaN(expiryDate.getTime())) {
    throw new AppError(httpStatus.BAD_REQUEST, "Invalid expiry date");
  }

  const created = await EmployeeDocument.create({
    employee: employee._id,
    documentType,
    documentName,
    fileData: file.buffer,
    originalFileName: path.basename(file.originalname),
    mimeType: file.mimetype,
    fileSize: file.size,
    uploadDate: new Date(),
    ...(expiryDate && { expiryDate }),
    uploadedBy: userId,
  });

  return EmployeeDocument.findById(created._id)
    .populate("employee", "employee_name employee_id")
    .lean();
};

const getDocumentFile = async (id: string) => {
  if (!Types.ObjectId.isValid(id)) {
    throw new AppError(httpStatus.BAD_REQUEST, "Invalid document ID");
  }

  const document = await EmployeeDocument.findById(id)
    .select("+fileData")
    .lean();
  if (!document) {
    throw new AppError(httpStatus.NOT_FOUND, "Document not found");
  }
  if (!document.fileData) {
    throw new AppError(httpStatus.NOT_FOUND, "Document file not found");
  }
  return {
    fileData: document.fileData,
    mimeType: document.mimeType,
    originalFileName: document.originalFileName,
  };
};

const deleteDocument = async (id: string) => {
  if (!Types.ObjectId.isValid(id)) {
    throw new AppError(httpStatus.BAD_REQUEST, "Invalid document ID");
  }

  const document = await EmployeeDocument.findById(id);
  if (!document) {
    throw new AppError(httpStatus.NOT_FOUND, "Document not found");
  }

  await document.deleteOne();
};

export const DocumentService = {
  getAllDocuments,
  createDocument,
  getDocumentFile,
  deleteDocument,
};
