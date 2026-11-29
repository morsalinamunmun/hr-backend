import { Types } from "mongoose";

export enum NoticeType {
  ANNOUNCEMENT = "Announcement",
  NOTICE = "Notice",
}

export enum NoticePriority {
  LOW = "Low",
  NORMAL = "Normal",
  HIGH = "High",
  URGENT = "Urgent",
}

export enum NoticeStatus {
  DRAFT = "Draft", // shudhu admin dekhbe
  PUBLISHED = "Published",
}

export interface INotice {
  title: string;
  description: string;
  type: NoticeType;
  priority: NoticePriority;
  status: NoticeStatus;

  publishDate: Date; // ei din theke shobai dekhbe
  expiryDate?: Date; // ei diner por list e dekhabe na

  isPinned: boolean; // upore dekhabe
  attachment?: string; // file path (/uploads/notices/...)

  createdBy?: Types.ObjectId | string;
  readBy: (Types.ObjectId | string)[]; // ke ke porechhe
}
