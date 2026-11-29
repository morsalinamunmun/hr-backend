import { Router } from "express";
import { auth } from "../auth/auth.middleware";
import { UserRole } from "../user/user.interface";
import { IncrementCompletionController } from "./incrementCompletion.controller";

const router = Router();
const adminOnly = auth(UserRole.ADMIN, UserRole.SUPER_ADMIN);

router.get(
  "/",
  auth(),
  IncrementCompletionController.getAllIncrementCompletions
);
router.post(
  "/",
  adminOnly,
  IncrementCompletionController.createIncrementCompletion
);

export const IncrementCompletionRoutes = router;
