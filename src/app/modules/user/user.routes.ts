import { Router } from "express";
import { UserControllers } from "./user.controller";
import { auth } from "../auth/auth.middleware";
import { UserRole } from "./user.interface";

const router = Router()

// router.post("/register", validateRequest(createUserZodSchema), UserControllers.createUser)
router.get("/users", auth(UserRole.SUPER_ADMIN, UserRole.ADMIN), UserControllers.getAllUsers)
// /api/v1/user/:id
router.get("/me", auth(), UserControllers.getMe);
router.get("/me/photo", auth(), UserControllers.getMyProfilePhoto);
router.patch(
  "/me/profile",
  auth(),
  UserControllers.uploadProfilePhoto,
  UserControllers.updateMyProfile,
);
router.patch("/verify/:id", auth(UserRole.SUPER_ADMIN, UserRole.ADMIN), UserControllers.verifyUser);
router.patch("/role/:id", auth(UserRole.SUPER_ADMIN), UserControllers.updateUserRole);
// Block / Unblock routes (only admin access ideally)
router.patch("/block/:id",  auth(UserRole.SUPER_ADMIN, UserRole.ADMIN), UserControllers.blockUser);
router.patch("/unblock/:id",  auth(UserRole.SUPER_ADMIN, UserRole.ADMIN), UserControllers.unblockUser);

export const UserRoutes = router