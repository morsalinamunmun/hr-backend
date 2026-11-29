import { Schema, model } from "mongoose";
import {
  INotice,
  NoticePriority,
  NoticeStatus,
  NoticeType,
} from "./notice.interface";

const NoticeSchema = new Schema<INotice>(
  {
    title: {
      type: String,
      required: [true, "Title is required"],
      trim: true,
    },
    description: {
      type: String,
      required: [true, "Description is required"],
      trim: true,
    },
    type: {
      type: String,
      enum: Object.values(NoticeType),
      default: NoticeType.NOTICE,
    },
    priority: {
      type: String,
      enum: Object.values(NoticePriority),
      default: NoticePriority.NORMAL,
    },
    status: {
      type: String,
      enum: Object.values(NoticeStatus),
      default: NoticeStatus.PUBLISHED,
    },

    publishDate: {
      type: Date,
      default: Date.now,
    },
    expiryDate: Date,

    isPinned: {
      type: Boolean,
      default: false,
    },
    attachment: String,

    createdBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
    },
    readBy: {
      type: [{ type: Schema.Types.ObjectId, ref: "User" }],
      default: [],
      select: false, // list e boro array pathabo na
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

NoticeSchema.index({ status: 1, publishDate: -1 });
NoticeSchema.index({ isPinned: -1, publishDate: -1 });

export const Notice = model<INotice>("Notice", NoticeSchema);
