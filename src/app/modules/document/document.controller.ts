import { Request, Response } from "express";
import { catchAsync } from "../../utils/catchAsync";
import { DocumentService } from "./document.service";

const getAllDocuments = catchAsync(async (_req: Request, res: Response) => {
  const result = await DocumentService.getAllDocuments();
  res.json({ success: true, data: result });
});

const createDocument = catchAsync(async (req: Request, res: Response) => {
  const result = await DocumentService.createDocument(
    req.body || {},
    req.file,
    req.user.userId,
  );
  res.status(201).json({
    success: true,
    message: "Document uploaded successfully",
    data: result,
  });
});

const downloadDocument = catchAsync(async (req: Request, res: Response) => {
  const file = await DocumentService.getDocumentFile(req.params.id);
  const safeFileName = file.originalFileName.replace(/[\r\n"]/g, "_");
  res
    .type(file.mimeType)
    .set(
      "Content-Disposition",
      `attachment; filename="${safeFileName}"; filename*=UTF-8''${encodeURIComponent(file.originalFileName)}`,
    )
    .send(file.fileData);
});

const deleteDocument = catchAsync(async (req: Request, res: Response) => {
  await DocumentService.deleteDocument(req.params.id);
  res.json({ success: true, message: "Document deleted successfully" });
});

export const DocumentController = {
  getAllDocuments,
  createDocument,
  downloadDocument,
  deleteDocument,
};
