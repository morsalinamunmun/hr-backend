import httpStatus from "http-status-codes";
import { Types } from "mongoose";
import AppError from "../../errorHelpers/AppError";
import { Employee } from "../employee/employee.model";
import { User } from "../user/user.model";
import { UserRole } from "../user/user.interface";
import {
  IIncrementCompletion,
  IncrementCompletion,
} from "./incrementCompletion.model";

interface IncrementCompletionRecord {
  employee_id: string;
  scheduled_date: string;
  effective_date: string;
}

const validateDate = (value: unknown, field: string): string => {
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value)
  ) {
    throw new AppError(
      httpStatus.BAD_REQUEST,
      `Invalid ${field}, use YYYY-MM-DD`
    );
  }

  const date = new Date(`${value}T00:00:00.000Z`);
  if (
    Number.isNaN(date.getTime()) ||
    date.toISOString().slice(0, 10) !== value
  ) {
    throw new AppError(
      httpStatus.BAD_REQUEST,
      `Invalid ${field}, use YYYY-MM-DD`
    );
  }

  return value;
};

const toRecord = (
  completion: Pick<
    IIncrementCompletion,
    "employee_id" | "scheduled_date" | "effective_date"
  >
): IncrementCompletionRecord => ({
  employee_id: completion.employee_id.toString(),
  scheduled_date: completion.scheduled_date,
  effective_date: completion.effective_date,
});

const isDuplicateKeyError = (
  error: unknown
): error is { code: number } =>
  typeof error === "object" &&
  error !== null &&
  "code" in error &&
  error.code === 11000;

const getAllIncrementCompletions = async (): Promise<
  IncrementCompletionRecord[]
> => {
  const completions = await IncrementCompletion.find()
    .select("employee_id scheduled_date effective_date -_id")
    .sort({ scheduled_date: 1 })
    .lean();

  return completions.map((completion) => toRecord(completion));
};

const getIncrementCompletionsForViewer = async (
  viewer?: { userId: string; email?: string; role: string }
): Promise<IncrementCompletionRecord[]> => {
  if (
    viewer?.role === UserRole.ADMIN ||
    viewer?.role === UserRole.SUPER_ADMIN
  ) {
    return getAllIncrementCompletions();
  }

  if (!viewer) return [];

  const user = await User.findById(viewer.userId)
    .select("employee_id email")
    .lean();

  const employee = await Employee.findOne(
    user?.employee_id
      ? { employee_id: user.employee_id }
      : { email: user?.email || viewer.email }
  )
    .select("_id")
    .lean();

  if (!employee) return [];

  const completions = await IncrementCompletion.find({
    employee_id: employee._id,
  })
    .select("employee_id scheduled_date effective_date -_id")
    .sort({ scheduled_date: 1 })
    .lean();

  return completions.map((completion) => toRecord(completion));
};

const createIncrementCompletion = async (
  payload: unknown
): Promise<IncrementCompletionRecord> => {
  if (
    typeof payload !== "object" ||
    payload === null ||
    Array.isArray(payload)
  ) {
    throw new AppError(httpStatus.BAD_REQUEST, "Invalid request body");
  }

  const body = payload as Record<string, unknown>;
  const employeeId = body.employee_id;
  if (
    typeof employeeId !== "string" ||
    !/^[0-9a-fA-F]{24}$/.test(employeeId) ||
    !Types.ObjectId.isValid(employeeId)
  ) {
    throw new AppError(httpStatus.BAD_REQUEST, "Invalid employee_id");
  }

  const scheduledDate = validateDate(body.scheduled_date, "scheduled_date");
  const effectiveDate = validateDate(body.effective_date, "effective_date");

  const employee = await Employee.findById(employeeId).select("_id").lean();
  if (!employee) {
    throw new AppError(httpStatus.NOT_FOUND, "Employee not found");
  }

  const filter = {
    employee_id: employee._id,
    scheduled_date: scheduledDate,
  };
  const values = {
    employee_id: employee._id,
    scheduled_date: scheduledDate,
    effective_date: effectiveDate,
  };

  try {
    const completion = await IncrementCompletion.findOneAndUpdate(
      filter,
      { $setOnInsert: values },
      { new: true, upsert: true, runValidators: true }
    );

    if (!completion) {
      throw new Error("Increment completion upsert returned no record");
    }

    return toRecord(completion);
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      const existing = await IncrementCompletion.findOne(filter);
      if (existing) {
        return toRecord(existing);
      }
    }

    throw error;
  }
};

export const IncrementCompletionService = {
  getAllIncrementCompletions,
  getIncrementCompletionsForViewer,
  createIncrementCompletion,
};
