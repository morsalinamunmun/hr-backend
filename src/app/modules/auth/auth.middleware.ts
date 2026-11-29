import { Request, Response, NextFunction } from "express";
import jwt, { JwtPayload } from "jsonwebtoken";
import httpStatus from "http-status-codes";
import AppError from "../../errorHelpers/AppError";
import { envVars } from "../../config/env";
import { UserRole } from "../user/user.interface";
import { User } from "../user/user.model";

export const auth = (...roles: UserRole[]) => {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      const rawAuth = req.headers.authorization?.trim();
      const rawToken = rawAuth?.startsWith("Bearer ")
        ? rawAuth.slice(7).trim()
        : rawAuth;
      const token = rawToken?.replace(/^"(.*)"$/, "$1").trim();

      if (!token || token === "null" || token === "undefined") {
        throw new AppError(httpStatus.UNAUTHORIZED, "Unauthorized");
      }

      let decoded: JwtPayload;
      try {
        decoded = jwt.verify(
          token,
          envVars.JWT_ACCESS_SECRET,
        ) as JwtPayload;
      } catch {
        throw new AppError(httpStatus.UNAUTHORIZED, "Invalid or expired token");
      }

      const userId = decoded._id || decoded.userId || decoded.id;
      if (!userId) {
        throw new AppError(httpStatus.UNAUTHORIZED, "Invalid token payload");
      }

      let role = decoded.role as UserRole;
      if (roles.length) {
        const currentUser = await User.findById(userId)
          .select("role isActive isVerified isDeleted")
          .lean();
        if (!currentUser || currentUser.isDeleted) {
          throw new AppError(httpStatus.UNAUTHORIZED, "User not found");
        }
        if (currentUser.isActive !== "ACTIVE" || currentUser.isVerified !== "APPROVED") {
          throw new AppError(httpStatus.FORBIDDEN, "Account is not active or approved");
        }
        role = currentUser.role;
        if (!roles.includes(role)) {
          throw new AppError(httpStatus.FORBIDDEN, "Forbidden: Access denied");
        }
      }

      req.user = {
        userId,
        email: decoded.email,
        role,
      };

      next();
    } catch (error) {
      next(error);
    }
  };
};
