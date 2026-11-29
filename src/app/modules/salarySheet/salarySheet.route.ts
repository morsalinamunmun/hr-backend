import { Router } from "express";
import multer from "multer";
import { SalarySheetController } from "./salarySheet.controller";
import { auth } from "../auth/auth.middleware";
import { UserRole } from "../user/user.interface";

const router = Router();

// JSON ba multipart/form-data — dutoi kaj korbe (file nibe na)
const parseForm = multer().none();

// Salary sheet shudhu admin / super admin
const adminOnly = auth(UserRole.ADMIN, UserRole.SUPER_ADMIN);

// { month: "2026-08", lunchCost?: 80 } — notun ba Draft regenerate
router.post("/generate", adminOnly, parseForm, SalarySheetController.generateSalarySheet);

// List (?year=2026 / ?month=2026-08), rows chara
router.get("/", adminOnly, SalarySheetController.getSalarySheets);

// Ek mash er full sheet
router.get("/month/:month", adminOnly, SalarySheetController.getSalarySheetByMonth);

// Save chara hisab dekha (?month=2026-08&lunchCost=80)
router.get("/preview", adminOnly, SalarySheetController.previewSalarySheet);

// Draft month and lunch cost update
router.patch("/:id", adminOnly, parseForm, SalarySheetController.updateSalarySheet);

// Row er manual field (OT, Conv., Late fee, remarks ...)
router.patch(
  "/:id/rows/:employeeId",
  adminOnly,
  parseForm,
  SalarySheetController.updateSalaryRow
);

// Lock + advance kisti kata
router.patch("/:id/finalize", adminOnly, SalarySheetController.finalizeSalarySheet);

// Shudhu Draft
router.delete("/:id", adminOnly, SalarySheetController.deleteSalarySheet);

export const SalarySheetRoutes = router;
