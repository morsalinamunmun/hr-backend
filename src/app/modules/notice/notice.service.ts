/* eslint-disable @typescript-eslint/no-explicit-any */
import httpStatus from "http-status-codes";
import fs from "fs";
import path from "path";
import { Types } from "mongoose";
import AppError from "../../errorHelpers/AppError";
import { User } from "../user/user.model";
import {
  NoticePriority,
  NoticeStatus,
  NoticeType,
} from "./notice.interface";
import { Notice } from "./notice.model";

const CREATOR_FIELDS = "name email employee_id";

// Ei field gulo client theke set/update kora jay
const EDITABLE_FIELDS = [
  "title",
  "description",
  "type",
  "priority",
  "status",
  "publishDate",
  "expiryDate",
  "isPinned",
] as const;

const checkEnum = (value: any, values: string[], field: string) => {
  if (value !== undefined && !values.includes(value)) {
    throw new AppError(
      httpStatus.BAD_REQUEST,
      `${field} must be one of: ${values.join(", ")}`
    );
  }
};

const parseDate = (value: any, field: string) => {
  if (value === undefined) return undefined;
  if (value === null || value === "") return null; // muche fela
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new AppError(httpStatus.BAD_REQUEST, `Invalid ${field}`);
  }
  return date;
};

// form-data te "true"/"false" string hisebe ashe
const parseBool = (value: any) => {
  if (value === undefined) return undefined;
  return value === true || value === "true" || value === "1" || value === 1;
};

const removeFile = (filePath?: string) => {
  if (!filePath) return;
  const full = path.join(process.cwd(), filePath.replace(/^\//, ""));
  fs.unlink(full, () => undefined); // file na thakle o error dibe na
};

const cleanPayload = (payload: any, isCreate: boolean) => {
  const data: any = {};
  for (const key of EDITABLE_FIELDS) {
    if (payload[key] !== undefined) data[key] = payload[key];
  }

  if (isCreate || data.title !== undefined) {
    if (!data.title || !String(data.title).trim()) {
      throw new AppError(httpStatus.BAD_REQUEST, "Title is required");
    }
  }
  if (isCreate || data.description !== undefined) {
    if (!data.description || !String(data.description).trim()) {
      throw new AppError(httpStatus.BAD_REQUEST, "Description is required");
    }
  }

  checkEnum(data.type, Object.values(NoticeType), "type");
  checkEnum(data.priority, Object.values(NoticePriority), "priority");
  checkEnum(data.status, Object.values(NoticeStatus), "status");

  if (data.publishDate !== undefined) {
    data.publishDate = parseDate(data.publishDate, "publishDate") || new Date();
  }
  if (data.expiryDate !== undefined) {
    data.expiryDate = parseDate(data.expiryDate, "expiryDate");
  }
  if (data.isPinned !== undefined) data.isPinned = parseBool(data.isPinned);

  return data;
};

const validateDates = (publishDate?: Date | null, expiryDate?: Date | null) => {
  if (publishDate && expiryDate && expiryDate < publishDate) {
    throw new AppError(
      httpStatus.BAD_REQUEST,
      "Expiry date must be after publish date"
    );
  }
};

// Normal user shudhu published, publishDate par hoyeche, expire hoyni emon gulo dekhbe
const visibleFilter = () => {
  const now = new Date();
  return {
    status: NoticeStatus.PUBLISHED,
    publishDate: { $lte: now },
    $or: [{ expiryDate: null }, { expiryDate: { $exists: false } }, { expiryDate: { $gte: now } }],
  };
};

const findOrThrow = async (id: string) => {
  if (!Types.ObjectId.isValid(id)) {
    throw new AppError(httpStatus.BAD_REQUEST, "Invalid ID format");
  }
  const notice = await Notice.findById(id);
  if (!notice) {
    throw new AppError(httpStatus.NOT_FOUND, "Notice not found");
  }
  return notice;
};

const createNotice = async (
  payload: any,
  userId?: string,
  attachment?: string
) => {
  try {
    const data = cleanPayload(payload, true);
    validateDates(data.publishDate, data.expiryDate);

    const created = await Notice.create({
      ...data,
      attachment,
      createdBy: userId,
    });

    return await Notice.findById(created._id).populate("createdBy", CREATOR_FIELDS);
  } catch (error) {
    removeFile(attachment); // validation fail hole upload kora file muche fela
    throw error;
  }
};

const getAllNotices = async (
  query: any,
  userId: string,
  isAdmin: boolean
) => {
  const page = Number(query.page) || 1;
  const limit = Number(query.limit) || 10;
  const skip = (page - 1) * limit;

  // Admin ?all=true dile draft / expired / future shob dekhbe
  const showAll = isAdmin && String(query.all) === "true";
  const conditions: any[] = showAll ? [] : [visibleFilter()];

  if (query.type) conditions.push({ type: query.type });
  if (query.priority) conditions.push({ priority: query.priority });
  if (showAll && query.status) conditions.push({ status: query.status });
  if (query.pinned !== undefined) {
    conditions.push({ isPinned: parseBool(query.pinned) });
  }

  if (query.search) {
    const escaped = String(query.search).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(escaped, "i");
    conditions.push({ $or: [{ title: regex }, { description: regex }] });
  }

  if (query.fromDate || query.toDate) {
    const range: any = {};
    if (query.fromDate) range.$gte = new Date(query.fromDate);
    if (query.toDate) {
      const end = new Date(query.toDate);
      end.setHours(23, 59, 59, 999);
      range.$lte = end;
    }
    conditions.push({ publishDate: range });
  }

  const filter = conditions.length ? { $and: conditions } : {};
  const userObjectId = new Types.ObjectId(String(userId));

  const [data, total] = await Promise.all([
    Notice.aggregate([
      { $match: filter },
      { $sort: { isPinned: -1, publishDate: -1, createdAt: -1 } },
      { $skip: skip },
      { $limit: limit },
      {
        $addFields: {
          isRead: { $in: [userObjectId, { $ifNull: ["$readBy", []] }] },
          readCount: { $size: { $ifNull: ["$readBy", []] } },
        },
      },
      { $project: { readBy: 0 } },
      {
        $lookup: {
          from: "users",
          localField: "createdBy",
          foreignField: "_id",
          as: "createdBy",
          pipeline: [{ $project: { name: 1, email: 1, employee_id: 1 } }],
        },
      },
      { $unwind: { path: "$createdBy", preserveNullAndEmptyArrays: true } },
    ]),
    Notice.countDocuments(filter),
  ]);

  return {
    data,
    meta: {
      page,
      limit,
      total,
      totalPage: Math.ceil(total / limit),
    },
  };
};

// Login user er koyta notice ekhono pora hoyni
const getUnreadCount = async (userId: string) => {
  const count = await Notice.countDocuments({
    $and: [visibleFilter(), { readBy: { $ne: new Types.ObjectId(String(userId)) } }],
  });
  return { unread: count };
};

// Ekta notice dekha + read hisebe mark
const getSingleNotice = async (id: string, userId: string, isAdmin: boolean) => {
  const notice = await findOrThrow(id);

  if (!isAdmin) {
    const visible = await Notice.exists({ $and: [{ _id: notice._id }, visibleFilter()] });
    if (!visible) {
      throw new AppError(httpStatus.NOT_FOUND, "Notice not found");
    }
  }

  const updated = await Notice.findByIdAndUpdate(
    id,
    { $addToSet: { readBy: userId } },
    { new: true }
  )
    .select("+readBy")
    .populate("createdBy", CREATOR_FIELDS)
    .lean();

  const result: any = { ...updated };
  const readCount = (result.readBy || []).length;
  delete result.readBy; // shob reader er list ekhane pathabo na

  return {
    ...result,
    isRead: true,
    readCount,
  };
};

const markAsRead = async (id: string, userId: string) => {
  await findOrThrow(id);
  await Notice.updateOne({ _id: id }, { $addToSet: { readBy: userId } });
  return { isRead: true };
};

const markAllAsRead = async (userId: string) => {
  const result = await Notice.updateMany(visibleFilter(), {
    $addToSet: { readBy: userId },
  });
  return { updated: result.modifiedCount };
};

// Admin: ke ke porechhe tar list
const getReaders = async (id: string) => {
  await findOrThrow(id);
  const notice = await Notice.findById(id).select("+readBy title").lean();

  // populate deleted user der bad dey, tai count raw id theke nei
  const readCount = notice?.readBy?.length || 0;
  const readers = await User.find({ _id: { $in: notice?.readBy || [] } })
    .select(CREATOR_FIELDS)
    .lean();

  return {
    title: notice?.title,
    readCount,
    readers,
  };
};

const updateNotice = async (
  id: string,
  payload: any,
  attachment?: string
) => {
  let existing;
  try {
    existing = await findOrThrow(id);
    const data = cleanPayload(payload, false);

    validateDates(
      data.publishDate !== undefined ? data.publishDate : existing.publishDate,
      data.expiryDate !== undefined ? data.expiryDate : existing.expiryDate
    );

    const $set: any = {};
    const $unset: any = {};
    for (const [key, value] of Object.entries(data)) {
      if (value === null) $unset[key] = "";
      else $set[key] = value;
    }

    // Notun file dile purono ta bodle jabe; removeAttachment=true dile muche jabe
    const removeOld =
      attachment || parseBool(payload.removeAttachment) === true;
    if (attachment) $set.attachment = attachment;
    else if (removeOld) $unset.attachment = "";

    const updated = await Notice.findByIdAndUpdate(
      id,
      {
        ...(Object.keys($set).length && { $set }),
        ...(Object.keys($unset).length && { $unset }),
      },
      { new: true, runValidators: true }
    ).populate("createdBy", CREATOR_FIELDS);

    if (removeOld && existing.attachment) removeFile(existing.attachment);

    return updated;
  } catch (error) {
    removeFile(attachment);
    throw error;
  }
};

const togglePin = async (id: string) => {
  const notice = await findOrThrow(id);
  notice.isPinned = !notice.isPinned;
  await notice.save();
  return await Notice.findById(id).populate("createdBy", CREATOR_FIELDS);
};

const deleteNotice = async (id: string) => {
  const notice = await findOrThrow(id);
  await notice.deleteOne();
  removeFile(notice.attachment);
  return notice;
};

export const NoticeService = {
  createNotice,
  getAllNotices,
  getUnreadCount,
  getSingleNotice,
  markAsRead,
  markAllAsRead,
  getReaders,
  updateNotice,
  togglePin,
  deleteNotice,
};
