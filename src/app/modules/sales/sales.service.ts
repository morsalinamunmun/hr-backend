import https from "https";
import { Types } from "mongoose";
import httpStatus from "http-status-codes";
import AppError from "../../errorHelpers/AppError";
import { ISalesRecord, SalesCompany } from "./sales.interface";
import { SalesRecord } from "./sales.model";

const GOOGLE_SHEET_ID = "1qazEx_mxnbBaluoaFgfjpE1DxvHUjlpiYHyXOrqM6wQ";
const SOURCE_SHEETS: {
  gid: string;
  company: SalesCompany;
  name: string;
}[] = [
  { gid: "0", company: "logistics", name: "Dropshep September" },
  { gid: "1512990445", company: "logistics", name: "Dropshep October" },
  { gid: "816068567", company: "logistics", name: "Dropshep November" },
  { gid: "2016171548", company: "software", name: "Tramessy September" },
  { gid: "265664432", company: "software", name: "Tramessy October" },
  { gid: "702712553", company: "software", name: "Tramessy November" },
];

const GOOGLE_HOSTS = ["docs.google.com", "googleusercontent.com"];

const getSheetCsv = (url: string, redirects = 0): Promise<string> =>
  new Promise((resolve, reject) => {
    const request = https.get(url, (response) => {
      const location = response.headers.location;
      if (
        response.statusCode &&
        response.statusCode >= 300 &&
        response.statusCode < 400 &&
        location
      ) {
        response.resume();
        if (redirects >= 5) {
          reject(new Error("Too many redirects while importing the sales sheet"));
          return;
        }

        const nextUrl = new URL(location, url);
        const allowedHost = GOOGLE_HOSTS.some(
          (host) =>
            nextUrl.hostname === host ||
            nextUrl.hostname.endsWith(`.${host}`),
        );
        if (nextUrl.protocol !== "https:" || !allowedHost) {
          reject(new Error("Unexpected sales sheet redirect"));
          return;
        }
        getSheetCsv(nextUrl.toString(), redirects + 1).then(resolve, reject);
        return;
      }

      if (response.statusCode !== 200) {
        response.resume();
        reject(
          new Error(
            `Sales sheet request failed with status ${response.statusCode ?? "unknown"}`,
          ),
        );
        return;
      }

      response.setEncoding("utf8");
      let body = "";
      response.on("data", (chunk: string) => {
        body += chunk;
      });
      response.on("end", () => resolve(body));
      response.on("error", reject);
    });

    request.setTimeout(15000, () => {
      request.destroy(new Error("Sales sheet request timed out"));
    });
    request.on("error", reject);
  });

const parseCsv = (csv: string) => {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;

  for (let index = 0; index < csv.length; index += 1) {
    const character = csv[index];
    if (quoted) {
      if (character === '"' && csv[index + 1] === '"') {
        cell += '"';
        index += 1;
      } else if (character === '"') {
        quoted = false;
      } else {
        cell += character;
      }
    } else if (character === '"') {
      quoted = true;
    } else if (character === ",") {
      row.push(cell);
      cell = "";
    } else if (character === "\n") {
      row.push(cell.replace(/\r$/, ""));
      if (row.some((value) => value.trim())) rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += character;
    }
  }

  if (cell || row.length) {
    row.push(cell.replace(/\r$/, ""));
    if (row.some((value) => value.trim())) rows.push(row);
  }
  return rows;
};

const parseSheetDate = (value: string) => {
  const normalized = value.trim().replace(/-/g, "/");
  const match = normalized.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/);
  if (!match) return "";

  const month = Number(match[1]);
  const day = Number(match[2]);
  let year = Number(match[3]);
  if (year < 100) year += 2000;

  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return "";
  }
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
};

const parseAmount = (value?: string) => {
  const number = Number(String(value ?? "").replace(/[,\s"]/g, ""));
  return Number.isFinite(number) ? number : 0;
};

const parseSheetRecords = (
  csv: string,
  sheet: (typeof SOURCE_SHEETS)[number],
): ISalesRecord[] => {
  let lastDate = "";
  const records: ISalesRecord[] = [];
  parseCsv(csv).forEach((row, rowIndex) => {
    const rawDate = row[1]?.trim() ?? "";
    const date = rawDate
      ? parseSheetDate(rawDate)
      : sheet.company === "software"
        ? lastDate
        : "";
    if (rawDate && date) lastDate = date;
    if (!date) return;

    const rawCustomer = row[2]?.trim() ?? "";
    if (rawCustomer.toLowerCase() === "total") return;

    const sourceKey = `${sheet.gid}:${rowIndex}`;
    if (sheet.company === "logistics") {
      const vehicleCount = parseAmount(row[3]);
      const laborCount = parseAmount(row[4]);
      const equipmentCount = parseAmount(row[5]);
      const offer = parseAmount(row[6]);
      const costing = parseAmount(row[7]);
      if (!vehicleCount && !laborCount && !equipmentCount && !offer && !costing) {
        return;
      }
      records.push({
        company: sheet.company,
        date,
        customer: rawCustomer || "Unassigned",
        vehicleCount,
        laborCount,
        equipmentCount,
        offer,
        costing,
        sourceSheet: sheet.name,
        sourceKey,
      });
      return;
    }

    if (!rawCustomer) return;
    const amount = parseAmount(row[4]);
    if (!amount) return;
    records.push({
      company: sheet.company,
      date,
      customer: rawCustomer,
      serviceType: row[3]?.trim() || undefined,
      amount,
      sourceSheet: sheet.name,
      sourceKey,
    });
  });
  return records;
};

const validateDate = (value: unknown, field: string) => {
  const date = String(value ?? "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw new AppError(
      httpStatus.BAD_REQUEST,
      `${field} must use YYYY-MM-DD format`,
    );
  }
  const parsed = new Date(`${date}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) {
    throw new AppError(httpStatus.BAD_REQUEST, `Invalid ${field}`);
  }
  return date;
};

const getSalesRecords = async (query: Record<string, unknown>) => {
  const filter: Record<string, unknown> = {};
  if (query.company === "logistics" || query.company === "software") {
    filter.company = query.company;
  }

  const dateRange: Record<string, string> = {};
  if (query.fromDate) {
    dateRange.$gte = validateDate(query.fromDate, "fromDate");
  }
  if (query.toDate) {
    dateRange.$lte = validateDate(query.toDate, "toDate");
  }
  if (dateRange.$gte && dateRange.$lte && dateRange.$gte > dateRange.$lte) {
    throw new AppError(
      httpStatus.BAD_REQUEST,
      "fromDate must be on or before toDate",
    );
  }
  if (Object.keys(dateRange).length) filter.date = dateRange;
  if (query.customer) {
    filter.customer = new RegExp(
      `^${String(query.customer).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`,
      "i",
    );
  }

  return SalesRecord.find(filter).sort({ date: -1, customer: 1 }).lean();
};

// Create ar update dutoi ekoi validation use kore
const SALES_NUMERIC_FIELDS = [
  "vehicleCount",
  "laborCount",
  "equipmentCount",
  "offer",
  "costing",
  "amount",
] as const;

const buildSalesRecord = (payload: Record<string, unknown>) => {
  if (payload.company !== "logistics" && payload.company !== "software") {
    throw new AppError(httpStatus.BAD_REQUEST, "Invalid sales company");
  }
  const date = validateDate(payload.date, "date");
  const customer = String(payload.customer ?? "").trim();
  if (!customer) {
    throw new AppError(httpStatus.BAD_REQUEST, "Customer is required");
  }

  const numericFields = SALES_NUMERIC_FIELDS;
  const record: Record<string, unknown> = {
    company: payload.company,
    date,
    customer,
    serviceType: String(payload.serviceType ?? "").trim(),
  };
  for (const field of numericFields) {
    if (payload[field] === undefined || payload[field] === "") continue;
    const value = Number(payload[field]);
    if (!Number.isFinite(value) || value < 0) {
      throw new AppError(
        httpStatus.BAD_REQUEST,
        `${field} must be a non-negative number`,
      );
    }
    record[field] = value;
  }

  if (
    payload.company === "logistics" &&
    record.offer === undefined &&
    record.costing === undefined
  ) {
    throw new AppError(
      httpStatus.BAD_REQUEST,
      "Offer or costing is required for logistics sales",
    );
  }
  if (payload.company === "software" && record.amount === undefined) {
    throw new AppError(
      httpStatus.BAD_REQUEST,
      "Amount is required for software sales",
    );
  }

  return record;
};

const createSalesRecord = async (payload: Record<string, unknown>) => {
  return SalesRecord.create(buildSalesRecord(payload));
};

const updateSalesRecord = async (
  id: string,
  payload: Record<string, unknown>,
) => {
  if (!Types.ObjectId.isValid(id)) {
    throw new AppError(httpStatus.BAD_REQUEST, "Invalid sales record id");
  }
  const record = buildSalesRecord(payload);
  // je numeric field payload e nai (jemon company change hole) seta remove hobe
  const unset: Record<string, ""> = {};
  for (const field of SALES_NUMERIC_FIELDS) {
    if (record[field] === undefined) unset[field] = "";
  }

  const updated = await SalesRecord.findByIdAndUpdate(
    id,
    {
      $set: record,
      ...(Object.keys(unset).length ? { $unset: unset } : {}),
    },
    { new: true, runValidators: true },
  );
  if (!updated) {
    throw new AppError(httpStatus.NOT_FOUND, "Sales record not found");
  }
  return updated;
};

const deleteSalesRecord = async (id: string) => {
  if (!Types.ObjectId.isValid(id)) {
    throw new AppError(httpStatus.BAD_REQUEST, "Invalid sales record id");
  }
  const deleted = await SalesRecord.findByIdAndDelete(id);
  if (!deleted) {
    throw new AppError(httpStatus.NOT_FOUND, "Sales record not found");
  }
  return deleted;
};

const importSpreadsheetSales = async () => {
  const sheetRecords = await Promise.all(
    SOURCE_SHEETS.map(async (sheet) => {
      const url = `https://docs.google.com/spreadsheets/d/${GOOGLE_SHEET_ID}/export?format=csv&gid=${sheet.gid}`;
      const csv = await getSheetCsv(url);
      return parseSheetRecords(csv, sheet);
    }),
  );
  const missingSheets = sheetRecords
    .map((records, index) => (records.length ? "" : SOURCE_SHEETS[index].name))
    .filter(Boolean);
  if (missingSheets.length) {
    throw new AppError(
      httpStatus.BAD_GATEWAY,
      `No sales records were found in: ${missingSheets.join(", ")}`,
    );
  }

  const records = sheetRecords.flat();
  if (!records.length) {
    throw new AppError(
      httpStatus.BAD_GATEWAY,
      "No sales records were found in the Google Sheets tabs",
    );
  }

  const result = await SalesRecord.bulkWrite(
    records.map((record) => ({
      updateOne: {
        filter: { sourceKey: record.sourceKey },
        update: { $setOnInsert: record },
        upsert: true,
      },
    })),
    { ordered: false },
  );
  const cleanup = await SalesRecord.deleteMany({
    sourceSheet: { $in: SOURCE_SHEETS.map((sheet) => sheet.name) },
    sourceKey: { $nin: records.map((record) => record.sourceKey) },
  });

  return {
    imported: result.upsertedCount,
    skipped: records.length - result.upsertedCount,
    totalInSheets: records.length,
    removed: cleanup.deletedCount,
  };
};

export const SalesService = {
  getSalesRecords,
  createSalesRecord,
  updateSalesRecord,
  deleteSalesRecord,
  importSpreadsheetSales,
};
