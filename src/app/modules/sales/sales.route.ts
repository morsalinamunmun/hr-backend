import { Router } from "express";
import { SalesController } from "./sales.controller";
import { auth } from "../auth/auth.middleware";
import { UserRole } from "../user/user.interface";

const router = Router();
const adminOnly = auth(UserRole.ADMIN, UserRole.SUPER_ADMIN);

router.get("/records", auth(), SalesController.getSalesRecords);
router.post("/records", adminOnly, SalesController.createSalesRecord);
router.patch("/records/:id", adminOnly, SalesController.updateSalesRecord);
router.delete("/records/:id", adminOnly, SalesController.deleteSalesRecord);
router.post(
  "/records/import",
  adminOnly,
  SalesController.importSpreadsheetSales,
);

export const SalesRoutes = router;
