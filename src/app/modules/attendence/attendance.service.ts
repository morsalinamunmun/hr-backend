/* eslint-disable @typescript-eslint/no-explicit-any */

import { Attendance } from "./attendance.model";
import { envVars } from "../../config/env";
import { isBase64Photo, saveAttendancePhotoFile } from "./attendance.photo";

// [CHANGE 2026-12-03] Attendance image capture temporarily off (MongoDB storage bachanor jonno).
// Flag false thakle notun kono photo DB te save hoy na; purono photo gulo jemon chilo thakbe.
// Abar chalu: hr-backend .env e ATTENDANCE_IMAGE_CAPTURE=true
// Chalu thakle photo ta uploads/attendance/ e file hisebe jay, DB te shudhu choto link save hoy
// (age puro base64 lekha DB te jeto).
const acceptAttendancePhoto = async (
  photo: string | undefined,
  date: string,
  kind: "in" | "out",
) => {
  if (!envVars.ATTENDANCE_IMAGE_CAPTURE || !isBase64Photo(photo)) return undefined;
  return saveAttendancePhotoFile(photo, date, kind);
};

interface MarkAttendancePayload {
  user_id: string;
  work_type: string;
  latitude?: number;
  longitude?: number;
  address?: string;
  photo?: string;
  timestamp: string | Date;
  type: "check-in" | "check-out";
  remarks?: string;
}

const markAttendance = async (payload: MarkAttendancePayload) => {
  // ager code: const { user_id, work_type, latitude, longitude, address, photo, timestamp, type } = payload;
  const { user_id, work_type, latitude, longitude, address, timestamp, type } = payload;
  // photo file ta shudhu tokhon e likha hoy jokhon attendance asolei save hobe (duplicate hole na)
  const normalizedWorkType = String(work_type || "")
    .trim()
    .toLowerCase()
    .replace(/-/g, " ");
  if (type === "check-in" && !["office", "field", "home office"].includes(normalizedWorkType)) {
    return { success: false, message: "work_type must be office, field, or home office" };
  }
  const punchLocation =
    typeof latitude === "number" &&
    Number.isFinite(latitude) &&
    typeof longitude === "number" &&
    Number.isFinite(longitude)
      ? { latitude, longitude, address }
      : undefined;
  // type onujayi check_in.remarks ba check_out.remarks e save hobe
  const remarks =
    typeof payload.remarks === "string" && payload.remarks.trim()
      ? payload.remarks.trim()
      : undefined;

  // আজকের date
  const today = new Date().toISOString().split("T")[0];

  // একই user, same date খুঁজে বের করা
  let attendance = await Attendance.findOne({ user_id, date: today });

  if (type === "check-in") {
    // duplicate check-in block
    if (attendance?.check_in?.timestamp) {
      return { success: false, message: "Check-in already done for today" };
    }

    const photo = await acceptAttendancePhoto(payload.photo, today, "in");

    // যদি কোন document না থাকে
    if (!attendance) {
      attendance = await Attendance.create({
        user_id,
        work_type: normalizedWorkType,
        date: today,
        check_in: {
          timestamp: new Date(timestamp),
          ...(punchLocation ? { location: punchLocation } : {}),
          photo,
          remarks,
        },
        // check_out intentionally not set - will be undefined
      });
    } else {
      // আগের document update (যেখানে check_in নেই কিন্তু check_out থাকতে পারে)
      attendance.work_type = normalizedWorkType;
      attendance.check_in = {
        timestamp: new Date(timestamp),
        ...(punchLocation ? { location: punchLocation } : {}),
        photo,
        remarks,
      };
      await attendance.save();
    }

    return { success: true, message: "Checked in successfully", data: attendance };
  }

  if (type === "check-out") {
    // check-in করা আছে কিনা validate
    if (!attendance?.check_in?.timestamp) {
      return { success: false, message: "Cannot check-out before check-in" };
    }

    // duplicate check-out block - properly check if check_out exists with data
    if (attendance.check_out?.timestamp) {
      return { success: false, message: "Check-out already done for today" };
    }

    // Additional checks to be absolutely sure
    if (attendance.check_out && Object.keys(attendance.check_out).length > 0) {
      // Check if it has any meaningful data
      if (attendance.check_out.location || attendance.check_out.photo) {
        return { success: false, message: "Check-out already done for today" };
      }
    }

    const photo = await acceptAttendancePhoto(payload.photo, today, "out");

    // check-out save
    attendance.check_out = {
      timestamp: new Date(timestamp),
      ...(punchLocation ? { location: punchLocation } : {}),
      photo,
      remarks,
    };
    await attendance.save();

    return { success: true, message: "Checked out successfully", data: attendance };
  }

  return { success: false, message: "Invalid attendance type" };
};

// user এর history
const getUserAttendance = async (userId: string) => {
  const records = await Attendance.find({ user_id: userId }).sort({ date: -1 });
  return records;
};

// get all attendance
// const getAllAttendance = async (query: any) => {
//   const { 
//     startDate, 
//     endDate, 
//     employee_id, 
//     page = 1, 
//     limit = 10 
//   } = query;

//   const match: any = {};

//   if (startDate && endDate) {
//     match.date = {
//       $gte: startDate,
//       $lte: endDate,
//     };
//   }

//   const skip = (Number(page) - 1) * Number(limit);

//   const pipeline: any[] = [
//     { $match: match },

//     {
//       $lookup: {
//         from: "users",
//         localField: "user_id",
//         foreignField: "_id",
//         as: "user",
//       },
//     },
//     { $unwind: "$user" },

//     // employee_id filter এখানে apply হবে 🔥
//     ...(employee_id
//       ? [{ $match: { "user.employee_id": employee_id } }]
//       : []),

//     { $sort: { date: -1 } },

//     {
//       $facet: {
//         data: [
//           { $skip: skip },
//           { $limit: Number(limit) },
//         ],
//         total: [
//           { $count: "count" }
//         ],
//       },
//     },
//   ];

//   const result = await Attendance.aggregate(pipeline);

//   const data = result[0].data;
//   const total = result[0].total[0]?.count || 0;

//   return {
//     data,
//     meta: {
//       total,
//       page: Number(page),
//       limit: Number(limit),
//       totalPage: Math.ceil(total / limit),
//     },
//   };
// };

// get all attendance
// const getAllAttendance = async (query: any) => {
//   const {
//     startDate,
//     endDate,
//     employee_id,
//     search,        // 🔥 নতুন: employee name search
//     page = 1,
//     limit = 10,
//   } = query;

//   const match: any = {};

//   if (startDate && endDate) {
//     match.date = {
//       $gte: startDate,
//       $lte: endDate,
//     };
//   }

//   const skip = (Number(page) - 1) * Number(limit);

//   const pipeline: any[] = [
//     { $match: match },

//     {
//       $lookup: {
//         from: "users",
//         localField: "user_id",
//         foreignField: "_id",
//         as: "user",
//       },
//     },
//     { $unwind: "$user" },

//     // employee_id filter
//     ...(employee_id
//       ? [{ $match: { "user.employee_id": employee_id } }]
//       : []),

//     // 🔥 search by employee name (case-insensitive)
//     ...(search
//       ? [
//           {
//             $match: {
//               "user.name": { $regex: search, $options: "i" },
//             },
//           },
//         ]
//       : []),

//     { $sort: { date: -1 } },

//     {
//       $facet: {
//         data: [{ $skip: skip }, { $limit: Number(limit) }],
//         total: [{ $count: "count" }],
//       },
//     },
//   ];

//   const result = await Attendance.aggregate(pipeline);
// console.log(result);
//   const data = result[0].data;
//   const total = result[0].total[0]?.count || 0;

//   return {
//     data,
//     meta: {
//       total,
//       page: Number(page),
//       limit: Number(limit),
//       totalPage: Math.ceil(total / limit),
//     },
//   };
// };

const getAllAttendance = async (query: any) => {
  const {
    startDate,
    endDate,
    employee_id,
    search,
    page = 1,
    limit = 10,
  } = query;

  const skip = (Number(page) - 1) * Number(limit);

  const attendanceMatch: any = {};

  if (startDate && endDate) {
    attendanceMatch.date = {
      $gte: startDate,
      $lte: endDate,
    };
  }

  const userMatch: any = {};

  if (employee_id?.trim()) {
    userMatch["user.employee_id"] = {
      $regex: employee_id.trim(),
      $options: "i",
    };
  }

  if (search?.trim()) {
    userMatch.$or = [
      {
        "user.name": {
          $regex: search.trim(),
          $options: "i",
        },
      },
      {
        "user.employee_id": {
          $regex: search.trim(),
          $options: "i",
        },
      },
    ];
  }

  const basePipeline: any[] = [
    {
      $match: attendanceMatch,
    },

    {
      $lookup: {
        from: "users",
        localField: "user_id",
        foreignField: "_id",
        as: "user",
      },
    },

    {
      $unwind: "$user",
    },

    ...(Object.keys(userMatch).length
      ? [
          {
            $match: userMatch,
          },
        ]
      : []),
  ];

  // $facet sob data ekta document e rakhto -> photo (base64) er karone
  // 16MB limit par hoye BSONObjectTooLarge error dito. Tai data ar count alada query.
  const [data, totalResult] = await Promise.all([
    Attendance.aggregate([
      ...basePipeline,
      { $sort: { date: -1 } },
      { $skip: skip },
      { $limit: Number(limit) },
      // password / auth info response e pathano hobe na
      { $project: { "user.password": 0, "user.auth": 0 } },
    ]).allowDiskUse(true),
    Attendance.aggregate([...basePipeline, { $count: "count" }]),
  ]);

  const total = totalResult[0]?.count ?? 0;

  return {
    data,
    meta: {
      total,
      page: Number(page),
      limit: Number(limit),
      totalPage: Math.ceil(total / Number(limit)),
    },
  };
};

// Get today's attendance for a user
const getTodayAttendance = async (userId: string) => {
  const today = new Date().toISOString().split("T")[0];
  const attendance = await Attendance.findOne({ user_id: userId, date: today });
  return attendance;
};

// Update check-out (if needed for corrections)
const updateCheckOut = async (userId: string, payload: Partial<MarkAttendancePayload>) => {
  const today = new Date().toISOString().split("T")[0];
  const { latitude, longitude, address, timestamp } = payload;
  const photo = await acceptAttendancePhoto(payload.photo, today, "out");

  const attendance = await Attendance.findOne({ user_id: userId, date: today });

  if (!attendance) {
    return { success: false, message: "No attendance record found for today" };
  }

  if (!attendance.check_in) {
    return { success: false, message: "Cannot update check-out before check-in" };
  }

  const resolvedLatitude = latitude ?? attendance.check_in.location?.latitude;
  const resolvedLongitude = longitude ?? attendance.check_in.location?.longitude;
  const location =
    typeof resolvedLatitude === "number" &&
    typeof resolvedLongitude === "number"
      ? {
          latitude: resolvedLatitude,
          longitude: resolvedLongitude,
          address: address || attendance.check_in.location?.address,
        }
      : undefined;

  attendance.check_out = {
    timestamp: new Date(timestamp || new Date()),
    ...(location ? { location } : {}),
    // ager code: photo: photo || attendance.check_in.photo,
    // capture off thakle check-in er photo check-out e copy hobe na (duplicate storage)
    ...(envVars.ATTENDANCE_IMAGE_CAPTURE
      ? { photo: photo || attendance.check_in.photo }
      : {}),
  };
  
  await attendance.save();

  return { success: true, message: "Check-out updated successfully", data: attendance };
};

// Kono attendance record er check-in ba check-out remarks bosano / edit kora
const updateRemarks = async (
  id: string,
  type?: string,
  remarks?: string
) => {
  if (type !== "check-in" && type !== "check-out") {
    return { success: false, message: "type must be 'check-in' or 'check-out'" };
  }

  const attendance = await Attendance.findById(id);

  if (!attendance) {
    return { success: false, message: "Attendance record not found" };
  }

  const key = type === "check-in" ? "check_in" : "check_out";

  if (!attendance[key]?.timestamp) {
    return { success: false, message: `No ${type} found for this record` };
  }

  attendance.set(
    `${key}.remarks`,
    typeof remarks === "string" ? remarks.trim() : ""
  );
  await attendance.save();

  return { success: true, message: "Remarks updated successfully", data: attendance };
};

export const AttendanceService = {
  updateRemarks,
  markAttendance,
  getUserAttendance,
  getAllAttendance,
  getTodayAttendance,
  updateCheckOut,
};