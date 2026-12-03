import crypto from "crypto";
import fs from "fs";
import path from "path";

// [CHANGE 2026-12-03] Attendance photo ar base64 hisebe MongoDB te save hoy na.
// Photo ta uploads/attendance/ folder e file hisebe rakha hoy,
// DB te shudhu choto link thake, jemon: /uploads/attendance/2026-12-03-in-9f2c4a1b7e3d5c60.jpg
// (uploads folder app.ts e "/uploads" route diye already serve hoy)

export const ATTENDANCE_PHOTO_DIR = path.join(process.cwd(), "uploads", "attendance");
export const ATTENDANCE_PHOTO_URL_PREFIX = "/uploads/attendance/";

// 120x120 photo khub choto; 2 MB er beshi hole reject (vul/kharap data atkanor jonno)
const MAX_PHOTO_BYTES = 2 * 1024 * 1024;

const DATA_URL_PATTERN = /^data:image\/(png|jpe?g|webp);base64,([A-Za-z0-9+/=\s]+)$/i;

export const isBase64Photo = (value: unknown): value is string =>
  typeof value === "string" && value.startsWith("data:image/");

/**
 * Base64 data URL ke file e likhe choto link return kore.
 * Valid image na hole undefined return kore (attendance tobuo save hobe, shudhu photo chara).
 */
export const saveAttendancePhotoFile = async (
  dataUrl: string,
  date: string,
  kind: "in" | "out",
): Promise<string | undefined> => {
  const match = DATA_URL_PATTERN.exec(dataUrl.trim());
  if (!match) return undefined;

  const ext = match[1].toLowerCase() === "png" ? "png" : match[1].toLowerCase() === "webp" ? "webp" : "jpg";
  const buffer = Buffer.from(match[2].replace(/\s/g, ""), "base64");
  if (!buffer.length || buffer.length > MAX_PHOTO_BYTES) return undefined;

  const safeDate = /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : new Date().toISOString().slice(0, 10);
  // random naam: link anuman kore onno karo photo dekha jabe na
  const fileName = `${safeDate}-${kind}-${crypto.randomBytes(8).toString("hex")}.${ext}`;

  await fs.promises.mkdir(ATTENDANCE_PHOTO_DIR, { recursive: true });
  await fs.promises.writeFile(path.join(ATTENDANCE_PHOTO_DIR, fileName), buffer);

  return `${ATTENDANCE_PHOTO_URL_PREFIX}${fileName}`;
};
