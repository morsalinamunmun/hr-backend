import { Request, Response } from "express";
import { catchAsync } from "../../utils/catchAsync";
import { UserRole } from "../user/user.interface";
import { NoticeService } from "./notice.service";
import { NOTICE_UPLOAD_PATH } from "./notice.upload";

const isAdminUser = (req: Request) =>
  [UserRole.ADMIN, UserRole.SUPER_ADMIN].includes(req.user.role);

const getFilePath = (req: Request) =>
  req.file ? `${NOTICE_UPLOAD_PATH}/${req.file.filename}` : undefined;

const createNotice = catchAsync(async (req: Request, res: Response) => {
  const result = await NoticeService.createNotice(
    req.body || {},
    req.user.userId,
    getFilePath(req)
  );

  res.status(201).json({
    success: true,
    message: `${result?.type || "Notice"} created successfully`,
    data: result,
  });
});

const getAllNotices = catchAsync(async (req: Request, res: Response) => {
  const result = await NoticeService.getAllNotices(
    req.query,
    req.user.userId,
    isAdminUser(req)
  );

  res.json({
    success: true,
    data: result.data,
    meta: result.meta,
  });
});

const getUnreadCount = catchAsync(async (req: Request, res: Response) => {
  const result = await NoticeService.getUnreadCount(req.user.userId);

  res.json({
    success: true,
    data: result,
  });
});

const getSingleNotice = catchAsync(async (req: Request, res: Response) => {
  const result = await NoticeService.getSingleNotice(
    req.params.id,
    req.user.userId,
    isAdminUser(req)
  );

  res.json({
    success: true,
    data: result,
  });
});

const markAsRead = catchAsync(async (req: Request, res: Response) => {
  const result = await NoticeService.markAsRead(req.params.id, req.user.userId);

  res.json({
    success: true,
    message: "Marked as read",
    data: result,
  });
});

const markAllAsRead = catchAsync(async (req: Request, res: Response) => {
  const result = await NoticeService.markAllAsRead(req.user.userId);

  res.json({
    success: true,
    message: "All marked as read",
    data: result,
  });
});

const getReaders = catchAsync(async (req: Request, res: Response) => {
  const result = await NoticeService.getReaders(req.params.id);

  res.json({
    success: true,
    data: result,
  });
});

const updateNotice = catchAsync(async (req: Request, res: Response) => {
  const result = await NoticeService.updateNotice(
    req.params.id,
    req.body || {},
    getFilePath(req)
  );

  res.json({
    success: true,
    message: "Updated successfully",
    data: result,
  });
});

const togglePin = catchAsync(async (req: Request, res: Response) => {
  const result = await NoticeService.togglePin(req.params.id);

  res.json({
    success: true,
    message: result?.isPinned ? "Pinned" : "Unpinned",
    data: result,
  });
});

const deleteNotice = catchAsync(async (req: Request, res: Response) => {
  await NoticeService.deleteNotice(req.params.id);

  res.json({
    success: true,
    message: "Deleted successfully",
  });
});

export const NoticeController = {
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
