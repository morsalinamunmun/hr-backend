
// modules/auth/auth.service.ts
import bcryptjs from "bcryptjs";
import httpStatus from "http-status-codes";
import { envVars } from "../../config/env";
import AppError from "../../errorHelpers/AppError";
import { IUser, UserStatus, UserVerified } from "../user/user.interface";
import { User } from "../user/user.model";
import { JwtPayload } from "jsonwebtoken";
import { generateToken, verifyTokenIgnoreExpiration } from "../../utils/jwt";


// const credentialsLogin = async (payload: Partial<IUser>) => {
//     const { email, password } = payload;

//     const isUserExist = await User.findOne({ email })

//     if (!isUserExist) {
//         throw new AppError(httpStatus.BAD_REQUEST, "Email does not exist")
//     }

//     const isPasswordMatched = await bcryptjs.compare(password as string, isUserExist.password as string)

//     if (!isPasswordMatched) {
//         throw new AppError(httpStatus.BAD_REQUEST, "Incorrect Password")
//     }

//      //  Approval Check
//   if (isUserExist.isVerified !== UserVerified.APPROVED) {
//     throw new AppError(
//       httpStatus.FORBIDDEN,
//       "Your account is pending approval."
//     );
//   }

//   //  Active / Block Check
//   if (isUserExist.isActive !== UserStatus.ACTIVE) {
//     throw new AppError(
//       httpStatus.FORBIDDEN,
//       "Your account is blocked or inactive."
//     );
//   }

//     const jwtPayload = {
//         _id: isUserExist._id,
//         email: isUserExist.email,
//         role: isUserExist.role,
//         work_type: isUserExist.work_type, 
//     }
//     const accessToken = generateToken(jwtPayload, envVars.JWT_ACCESS_SECRET, envVars.JWT_ACCESS_EXPIRES)

//     return {
//         accessToken
//     }

// }

//user - login - token (email, role, _id) - booking / payment / booking / payment cancel - token 


const credentialsLogin = async (payload: Partial<IUser>) => {
  const { email, password } = payload;

  const isUserExist = await User.findOne({ email });

  if (!isUserExist) {
    throw new AppError(httpStatus.BAD_REQUEST, "Email does not exist");
  }

  const isPasswordMatched = await bcryptjs.compare(
    password as string,
    isUserExist.password as string
  );

  if (!isPasswordMatched) {
    throw new AppError(httpStatus.BAD_REQUEST, "Incorrect Password");
  }

  // Approval Check
  if (isUserExist.isVerified !== UserVerified.APPROVED) {
    throw new AppError(
      httpStatus.FORBIDDEN,
      "Your account is pending approval."
    );
  }

  // Active Check
  if (isUserExist.isActive !== UserStatus.ACTIVE) {
    throw new AppError(
      httpStatus.FORBIDDEN,
      "Your account is blocked or inactive."
    );
  }

  const jwtPayload = {
    _id: isUserExist._id,
    email: isUserExist.email,
    role: isUserExist.role,
    work_type: isUserExist.work_type,
  };

  // Persistent session token until explicit logout
  const accessToken = generateToken(
    jwtPayload,
    envVars.JWT_ACCESS_SECRET,
    "never"
  );

  return {
    accessToken,
    user: {
      _id: isUserExist._id,
      email: isUserExist.email,
      role: isUserExist.role,
      work_type: isUserExist.work_type,
      name: isUserExist.name,
      employee_id: isUserExist.employee_id,
    },
  };
};

const extractToken = (raw?: string): string | null => {
  if (!raw || typeof raw !== "string") return null;
  const trimmed = raw.trim();
  const withoutBearer = trimmed.startsWith("Bearer ")
    ? trimmed.slice(7).trim()
    : trimmed;
  const cleaned = withoutBearer.replace(/^"(.*)"$/, "$1").trim();
  if (!cleaned || cleaned === "null" || cleaned === "undefined") return null;
  return cleaned;
};

// Re-issues a non-expiring token for an active, approved user whose old JWT expired
const refreshSession = async (rawToken?: string) => {
  const token = extractToken(rawToken);
  if (!token) {
    throw new AppError(httpStatus.UNAUTHORIZED, "Unauthorized");
  }

  let decoded: JwtPayload;
  try {
    decoded = verifyTokenIgnoreExpiration(
      token,
      envVars.JWT_ACCESS_SECRET
    ) as JwtPayload;
  } catch {
    throw new AppError(httpStatus.UNAUTHORIZED, "Invalid token");
  }

  const userId = decoded._id || decoded.userId || decoded.id;
  if (!userId) {
    throw new AppError(httpStatus.UNAUTHORIZED, "Invalid token");
  }

  const user = await User.findById(userId).select("-password");
  if (!user || user.isDeleted) {
    throw new AppError(httpStatus.UNAUTHORIZED, "User not found");
  }

  if (user.isVerified !== UserVerified.APPROVED) {
    throw new AppError(
      httpStatus.FORBIDDEN,
      "Your account is pending approval."
    );
  }

  if (user.isActive !== UserStatus.ACTIVE) {
    throw new AppError(
      httpStatus.FORBIDDEN,
      "Your account is blocked or inactive."
    );
  }

  const jwtPayload = {
    _id: user._id,
    email: user.email,
    role: user.role,
    work_type: user.work_type,
  };

  const accessToken = generateToken(
    jwtPayload,
    envVars.JWT_ACCESS_SECRET,
    "never"
  );

  return {
    accessToken,
    user: {
      _id: user._id,
      email: user.email,
      role: user.role,
      work_type: user.work_type,
      name: user.name,
      employee_id: user.employee_id,
    },
  };
};

export const AuthServices = {
    credentialsLogin,
    refreshSession,
}