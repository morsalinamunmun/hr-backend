/* eslint-disable no-console, @typescript-eslint/no-explicit-any */
/**
 * Purono attendance photo (base64 lekha) ke file e niye jay, DB te shudhu choto link rakhe.
 *
 * Live (cPanel) server e cholate hobe, karon file gulo sei server er uploads/attendance/ e thakbe.
 *
 *   npm run build
 *   npm run migrate:attendance-photos                 -> DRY RUN: shudhu gune dekhay, kichu bodlay na
 *   npm run migrate:attendance-photos -- --apply      -> asol kaj (age backup file banay)
 *   npm run migrate:attendance-photos -- --restore private_uploads/attendance-photo-backup-XXXX.json
 *                                                     -> backup theke purono base64 ferot
 *
 * Nirapotta:
 *  - --apply er age sob purono base64 private_uploads/ e ekta JSON backup e likhe rakhe (public na).
 *  - Shudhu check_in.photo / check_out.photo field bodlay, onno kichu na.
 *  - Field ta jodi ekhono sei same base64 thake tobei bodlay (majhe keu bodle dile skip).
 *  - Abar chalale already-link field gulo skip hoy (bar bar chalano safe).
 */
import fs from "fs";
import path from "path";
import mongoose from "mongoose";
import { envVars } from "../app/config/env";
import { Attendance } from "../app/modules/attendence/attendance.model";
import {
  ATTENDANCE_PHOTO_URL_PREFIX,
  isBase64Photo,
  saveAttendancePhotoFile,
} from "../app/modules/attendence/attendance.photo";

type PhotoField = "check_in.photo" | "check_out.photo";
interface BackupEntry {
  _id: string;
  field: PhotoField;
  original: string;
  link?: string;
}

const FIELDS: { field: PhotoField; kind: "in" | "out" }[] = [
  { field: "check_in.photo", kind: "in" },
  { field: "check_out.photo", kind: "out" },
];

const BACKUP_DIR = path.join(process.cwd(), "private_uploads");

const getField = (doc: any, field: PhotoField) =>
  field === "check_in.photo" ? doc.check_in?.photo : doc.check_out?.photo;

const formatBytes = (bytes: number) =>
  bytes > 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(2)} MB` : `${(bytes / 1024).toFixed(1)} KB`;

const findBase64Docs = () =>
  Attendance.find({
    $or: [{ "check_in.photo": /^data:image\// }, { "check_out.photo": /^data:image\// }],
  })
    .select({ date: 1, "check_in.photo": 1, "check_out.photo": 1 })
    .lean();

const dryRun = async () => {
  const docs = await findBase64Docs();
  let count = 0;
  let bytes = 0;
  for (const doc of docs) {
    for (const { field } of FIELDS) {
      const value = getField(doc, field);
      if (isBase64Photo(value)) {
        count += 1;
        bytes += value.length;
      }
    }
  }
  console.log(`DRY RUN — kichu bodlano hoyni.`);
  console.log(`Base64 photo ache: ${count} ta (${docs.length} ta attendance record e), mot ${formatBytes(bytes)}.`);
  console.log(`Asol kaj korte (local): npm run migrate:attendance-photos:dev -- --apply`);
  console.log(`Asol kaj korte (server/dist): npm run migrate:attendance-photos -- --apply`);
};

const apply = async () => {
  const docs = await findBase64Docs();
  const entries: BackupEntry[] = [];
  for (const doc of docs) {
    for (const { field } of FIELDS) {
      const value = getField(doc, field);
      if (isBase64Photo(value)) entries.push({ _id: String(doc._id), field, original: value });
    }
  }
  if (!entries.length) {
    console.log("Kono base64 photo nai — kichu korar nai.");
    return;
  }

  // 1) Backup age (kichu bodlanor age)
  await fs.promises.mkdir(BACKUP_DIR, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const backupFile = path.join(BACKUP_DIR, `attendance-photo-backup-${stamp}.json`);
  await fs.promises.writeFile(backupFile, JSON.stringify(entries));
  console.log(`Backup: ${backupFile} (${entries.length} ta photo)`);

  // 2) Protita photo file e likhe, DB te link bosano
  const dateById = new Map(docs.map((d: any) => [String(d._id), String(d.date || "")]));
  let converted = 0;
  let skipped = 0;
  let savedBytes = 0;
  for (const entry of entries) {
    const kind = entry.field === "check_in.photo" ? "in" : "out";
    const link = await saveAttendancePhotoFile(entry.original, dateById.get(entry._id) || "", kind);
    if (!link) {
      skipped += 1;
      console.warn(`Skip (valid image na): ${entry._id} ${entry.field}`);
      continue;
    }
    const result = await Attendance.updateOne(
      { _id: entry._id, [entry.field]: entry.original },
      { $set: { [entry.field]: link } },
    );
    if (result.modifiedCount === 1) {
      entry.link = link;
      converted += 1;
      savedBytes += entry.original.length - link.length;
    } else {
      skipped += 1;
      await fs.promises.rm(path.join(process.cwd(), link), { force: true });
      console.warn(`Skip (record bodle geche): ${entry._id} ${entry.field}`);
    }
  }
  await fs.promises.writeFile(backupFile, JSON.stringify(entries));
  console.log(`Done: ${converted} ta photo link e bodlano holo, ${skipped} ta skip. DB te ~${formatBytes(savedBytes)} kom.`);
};

const restore = async (file: string) => {
  const entries: BackupEntry[] = JSON.parse(await fs.promises.readFile(path.resolve(file), "utf8"));
  let restored = 0;
  for (const entry of entries) {
    // link na thakle (majh pothe theme gele) jekono attendance link match kore
    const current = entry.link ?? { $regex: `^${ATTENDANCE_PHOTO_URL_PREFIX}` };
    const result = await Attendance.updateOne(
      { _id: entry._id, [entry.field]: current },
      { $set: { [entry.field]: entry.original } },
    );
    restored += result.modifiedCount;
  }
  console.log(`Restore: ${restored} ta photo abar base64 e ferot neya holo.`);
};

const main = async () => {
  const args = process.argv.slice(2);
  await mongoose.connect(envVars.DB_URL);
  try {
    const restoreIndex = args.indexOf("--restore");
    if (restoreIndex >= 0) {
      if (!args[restoreIndex + 1]) throw new Error("--restore er pore backup file er path din");
      await restore(args[restoreIndex + 1]);
    } else if (args.includes("--apply")) {
      await apply();
    } else {
      await dryRun();
    }
  } finally {
    await mongoose.disconnect();
  }
};

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
