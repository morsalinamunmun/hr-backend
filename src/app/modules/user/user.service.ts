
import bcryptjs from "bcryptjs"
import httpStatus from "http-status-codes"
import type { HydratedDocument } from "mongoose"
import { envVars } from "../../config/env"
import type { IUser, IUserAuth } from "./user.interface"
import { UserStatus, UserVerified,UserRole } from "./user.interface"
import { User } from "./user.model"
import AppError from "../../errorHelpers/AppError"

// const createUser = async (payload: Partial<IUser>) => {
//   const { email, password, role, ...rest } = payload

//   const isUserExist = await User.findOne({ email })
//   if (isUserExist) {
//     throw new AppError(httpStatus.BAD_REQUEST, "User Already Exist")
//   }

//   const hashedPassword = await bcryptjs.hash(password as string, Number(envVars.BCRYPT_SALT_ROUND))

//   const authProvider: IUserAuth = {
//     provider: "credentials",
//     providerId: email as string,
//   }

//   // Fixed: Changed 'auths' to 'auth' to match your schema
//   const user = await User.create({
//     email,
//     password: hashedPassword,
//     auth: [authProvider], // This was 'auths' before, should be 'auth'
//     role: role as UserRole,
//       isActive: UserStatus.ACTIVE,
//   isVerified: UserVerified.PENDING,  // Set default status to PENDING
//     ...rest, // This includes the role from the request
//   })

//   return user
// }

// const createUser = async (payload: Partial<IUser>) => {
//   const { email, password, role, ...rest } = payload

//   const isUserExist = await User.findOne({ email })
//   if (isUserExist) {
//     throw new AppError(httpStatus.BAD_REQUEST, "User Already Exist")
//   }

//   // 🔹 Last employee id বের করো
//   const lastUser = await User.findOne()
//     .sort({ createdAt: -1 })
//     .select("employee_id")

//   let newEmployeeId = "250060" // default start

//   if (lastUser?.employee_id) {
//     const lastIdNumber = parseInt(lastUser.employee_id)
//     newEmployeeId = String(lastIdNumber + 1)
//   }

//   const hashedPassword = await bcryptjs.hash(
//     password as string,
//     Number(envVars.BCRYPT_SALT_ROUND)
//   )

//   const authProvider: IUserAuth = {
//     provider: "credentials",
//     providerId: email as string,
//   }

//   const user = await User.create({
//     email,
//     password: hashedPassword,
//     employee_id: newEmployeeId, // 🔥 auto generated
//     auth: [authProvider],
//     role: role as UserRole,
//     isActive: UserStatus.ACTIVE,
//     isVerified: UserVerified.PENDING,
//     ...rest,
//   })

//   return user
// }


const createUser = async (payload: Partial<IUser>) => {
  const { email, password, role, ...rest } = payload;

  // Check duplicate email
  const isUserExist = await User.findOne({ email });

  if (isUserExist) {
    throw new AppError(
      httpStatus.BAD_REQUEST,
      "User Already Exist"
    );
  }

  // Find the highest existing employee ID
  const lastUser = await User.findOne({
    employee_id: { $regex: /^\d+$/ },
  })
    .sort({ employee_id: -1 })
    .select("employee_id")
    .lean();

  // Start from 250060 if no employee exists
  const lastIdNumber = lastUser?.employee_id
    ? Number(lastUser.employee_id)
    : 250059;

  const newEmployeeId = String(lastIdNumber + 1);

  // Hash password
  const hashedPassword = await bcryptjs.hash(
    password as string,
    Number(envVars.BCRYPT_SALT_ROUND)
  );

  const authProvider: IUserAuth = {
    provider: "credentials",
    providerId: email as string,
  };

  const user = await User.create({
    ...rest,
    email,
    password: hashedPassword,
    employee_id: newEmployeeId,
    auth: [authProvider],
    role: role as UserRole,
    isActive: UserStatus.ACTIVE,
    isVerified: UserVerified.PENDING,
  });

  return user;
};

const verifyUser = async (
  id: string,
  requesterRole: UserRole,
  requestedRole?: unknown,
) => {
  const user = await User.findById(id);
  if (!user) throw new AppError(404, "User not found");

  if (requestedRole !== undefined) {
    if (requesterRole !== UserRole.SUPER_ADMIN) {
      throw new AppError(httpStatus.FORBIDDEN, "Only Super Admin can change user roles");
    }
    if (requestedRole !== UserRole.USER && requestedRole !== UserRole.ADMIN) {
      throw new AppError(httpStatus.BAD_REQUEST, "Invalid role");
    }
    if (user.role === UserRole.SUPER_ADMIN) {
      throw new AppError(httpStatus.FORBIDDEN, "Super Admin role cannot be changed here");
    }
    user.role = requestedRole;
  }

  user.isVerified = UserVerified.APPROVED;
  await user.save();

  return toPublicUser(user);
}; 

const getAllUsers = async () => {
  const users = await User.find({}).select("-password -profileImageData -profileImageMimeType")
  const totalUsers = await User.countDocuments()
  return {
    data: users,
    meta: {
      total: totalUsers,
    },
  }
}

// get single user
const getUserById = async (id: string) => {
  const user = await User.findById(id).select("-password +profileImageData");
  if (!user) return null;
  return toPublicUser(user, true);
};

const toPublicUser = (
  user: HydratedDocument<IUser>,
  includeOwnPhoto = false,
) => {
  const result = user.toObject();
  delete result.password;
  delete result.profileImageData;
  delete result.profileImageMimeType;
  if (
    includeOwnPhoto &&
    (user.profileImageData || user.profileImageMimeType)
  ) {
    result.picture = "/api/v1/user/me/photo";
  }
  return result;
};

const updateMyProfile = async (
  userId: string,
  payload: Record<string, unknown>,
  photo?: Express.Multer.File,
) => {
  const user = await User.findById(userId).select(
    "+password +profileImageMimeType",
  );
  if (!user) throw new AppError(httpStatus.NOT_FOUND, "User not found");

  const updates: Record<string, unknown> = {};
  let unsetPhone = false;

  if (payload.name !== undefined) {
    const name = String(payload.name).trim();
    if (name.length < 2 || name.length > 50) {
      throw new AppError(httpStatus.BAD_REQUEST, "Name must be 2 to 50 characters");
    }
    updates.name = name;
  }

  if (payload.phone !== undefined) {
    const phone = String(payload.phone).trim();
    if (phone && !/^(?:\+8801\d{9}|01\d{9})$/.test(phone)) {
      throw new AppError(httpStatus.BAD_REQUEST, "Enter a valid Bangladesh phone number");
    }
    if (phone) {
      updates.phone = phone;
    } else {
      unsetPhone = true;
    }
  }

  const currentPassword = String(payload.currentPassword || "");
  const newPassword = String(payload.newPassword || "");
  if (currentPassword || newPassword) {
    if (!currentPassword || !newPassword) {
      throw new AppError(
        httpStatus.BAD_REQUEST,
        "Current and new password are both required",
      );
    }
    if (user.password) {
      const currentPasswordMatches = await bcryptjs.compare(
        currentPassword,
        user.password,
      );
      if (!currentPasswordMatches) {
        throw new AppError(httpStatus.BAD_REQUEST, "Current password is incorrect");
      }
    }
    if (
      newPassword.length < 8 ||
      !/[A-Z]/.test(newPassword) ||
      !/[!@#$%^&*]/.test(newPassword) ||
      !/\d/.test(newPassword)
    ) {
      throw new AppError(
        httpStatus.BAD_REQUEST,
        "New password must be 8+ characters with an uppercase letter, number and special character",
      );
    }
    updates.password = await bcryptjs.hash(
      newPassword,
      Number(envVars.BCRYPT_SALT_ROUND),
    );
  }

  if (photo) {
    updates.profileImageData = photo.buffer;
    updates.profileImageMimeType = photo.mimetype;
  }

  const updateQuery: {
    $set: Record<string, unknown>;
    $unset?: Record<string, 1>;
  } = { $set: updates };
  if (unsetPhone) updateQuery.$unset = { phone: 1 };

  const updatedUser = await User.findByIdAndUpdate(userId, updateQuery, {
    new: true,
    runValidators: true,
  }).select("+profileImageMimeType");
  if (!updatedUser) throw new AppError(httpStatus.NOT_FOUND, "User not found");

  return toPublicUser(updatedUser, true);
};

const getMyProfilePhoto = async (userId: string) => {
  const user = await User.findById(userId).select(
    "+profileImageData +profileImageMimeType",
  );
  if (!user?.profileImageData || !user.profileImageMimeType) {
    throw new AppError(httpStatus.NOT_FOUND, "Profile photo not found");
  }
  return {
    data: user.profileImageData,
    mimeType: user.profileImageMimeType,
  };
};

const updateUserRole = async (id: string, requestedRole: unknown) => {
  if (requestedRole !== UserRole.USER && requestedRole !== UserRole.ADMIN) {
    throw new AppError(httpStatus.BAD_REQUEST, "Invalid role");
  }
  const user = await User.findById(id);
  if (!user) throw new AppError(httpStatus.NOT_FOUND, "User not found");
  if (user.role === UserRole.SUPER_ADMIN) {
    throw new AppError(httpStatus.FORBIDDEN, "Super Admin role cannot be changed here");
  }
  user.role = requestedRole;
  await user.save();
  return toPublicUser(user);
};

const blockUser = async (userId: string, requesterRole: UserRole) => {
  const user = await User.findById(userId);

  if (!user) {
    throw new AppError(httpStatus.NOT_FOUND, "User not found");
  }

  if (  requesterRole === UserRole.ADMIN &&
    user.role === UserRole.SUPER_ADMIN) {
    throw new AppError( httpStatus.FORBIDDEN,
      "Admin cannot block Super Admin");
  }

  user.isActive = UserStatus.BLOCKED; // UserStatus.BLOCKED
  await user.save();

  return toPublicUser(user);
};

const unblockUser = async (userId: string) => {
  const user = await User.findById(userId);

  if (!user) {
    throw new AppError(httpStatus.NOT_FOUND, "User not found");
  }

  user.isActive = UserStatus.ACTIVE; // UserStatus.ACTIVE
  await user.save();

  return toPublicUser(user);
};

export const UserServices = {
  createUser,
  verifyUser,
  getAllUsers,
  getUserById,
  updateMyProfile,
  getMyProfilePhoto,
  updateUserRole,
  blockUser,
  unblockUser
}
