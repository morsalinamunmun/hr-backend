import { Router } from "express";
import multer from "multer";
import { LunchController } from "./lunch.controller";
import { auth } from "../auth/auth.middleware";
import { UserRole } from "../user/user.interface";

const router = Router();

// JSON ba multipart/form-data — dutoi kaj korbe (file nibe na)
const parseForm = multer().none();

const adminOnly = auth(UserRole.ADMIN, UserRole.SUPER_ADMIN);

// Nijer account theke entry: { date, lunch: "Yes" | "No" }
router.post("/", auth(), parseForm, LunchController.upsertMyLunch);

// Nijer entry + total lunch (?month=2026-11 / ?date= / ?fromDate=&toDate=)
router.get("/me", auth(), LunchController.getMyLunch);

// All authenticated users can see today's shared lunch list on the dashboard.
router.get("/summary/daily", auth(), LunchController.getDailyLunchSummary);

// Monthly and range reports remain admin-only.
router.get("/summary", adminOnly, LunchController.getLunchSummary);

// Admin: sob user er entry
router.get("/", adminOnly, LunchController.getAllLunch);

// Admin: jekono entry er Yes/No update
router.patch("/:id", adminOnly, parseForm, LunchController.updateLunch);

router.delete("/:id", auth(), LunchController.deleteLunch);

export const LunchRoutes = router;
