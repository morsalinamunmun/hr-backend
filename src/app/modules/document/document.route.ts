import { Router } from "express";
import { auth } from "../auth/auth.middleware";
import { DocumentController } from "./document.controller";
import { uploadDocumentFile } from "./document.upload";

const router = Router();

router.get("/", auth(), DocumentController.getAllDocuments);
router.post(
  "/",
  auth(),
  uploadDocumentFile.single("file"),
  DocumentController.createDocument,
);
router.get("/:id/file", auth(), DocumentController.downloadDocument);
router.delete("/:id", auth(), DocumentController.deleteDocument);

export const DocumentRoutes = router;
