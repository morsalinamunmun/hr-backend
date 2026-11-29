import { Router } from "express";
import { NoticeController } from "./notice.controller";
import { auth } from "../auth/auth.middleware";
import { UserRole } from "../user/user.interface";
import { uploadNoticeAttachment } from "./notice.upload";

const router = Router();

const adminOnly = auth(UserRole.ADMIN, UserRole.SUPER_ADMIN);

// ---- Sob logged-in user ----

// List (?type=Announcement|Notice, priority, pinned, search, fromDate, toDate, page, limit)
// Admin ?all=true dile draft/expired/future shob dekhbe
router.get("/", auth(), NoticeController.getAllNotices);

// Koyta notice pora hoyni (badge er jonno)
router.get("/unread-count", auth(), NoticeController.getUnreadCount);

router.patch("/read-all", auth(), NoticeController.markAllAsRead);

// Ekta notice dekha (auto read mark hoy)
router.get("/:id", auth(), NoticeController.getSingleNotice);

router.patch("/:id/read", auth(), NoticeController.markAsRead);

// ---- Admin / Super Admin ----

// Attachment field name: "attachment" (image ba PDF, 5MB)
router.post(
  "/",
  adminOnly,
  uploadNoticeAttachment.single("attachment"),
  NoticeController.createNotice
);

router.patch(
  "/:id",
  adminOnly,
  uploadNoticeAttachment.single("attachment"),
  NoticeController.updateNotice
);

router.patch("/:id/pin", adminOnly, NoticeController.togglePin);

router.get("/:id/readers", adminOnly, NoticeController.getReaders);

router.delete("/:id", adminOnly, NoticeController.deleteNotice);

export const NoticeRoutes = router;
