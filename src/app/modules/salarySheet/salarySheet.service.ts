/* eslint-disable @typescript-eslint/no-explicit-any */
import httpStatus from "http-status-codes";
import mongoose, { Types } from "mongoose";
import AppError from "../../errorHelpers/AppError";
import { Employee } from "../employee/employee.model";
import { User } from "../user/user.model";
import { Attendance } from "../attendence/attendance.model";
import { Leave } from "../leave/leave.model";
import { Lunch } from "../lunch/lunch.model";
import { LunchOption } from "../lunch/lunch.interface";
import { Holiday } from "../holiday/holiday.model";
import { Bonus } from "../bonus/bonus.model";
import { AdvanceSalary } from "../advanceSalary/advanceSalary.model";
import { AdvanceSalaryStatus } from "../advanceSalary/advanceSalary.interface";
import { SalarySheet } from "./salarySheet.model";
import {
  ISalaryManualFields,
  ISalaryRow,
  SalarySheetStatus,
} from "./salarySheet.interface";

// ---------------- Policy (existing project rules) ----------------
const WEEKLY_OFF = [5]; // Friday — attendance report er same rule
const DEFAULT_LUNCH_COST = 80; // per day total lunch cost
const ON_TIME_LIMIT = 9 * 60; // 9:00 porjonto on time
const LATE_LIMIT = 9 * 60 + 15; // 9:01-9:15 Late, er pore Extra Late
const EXTRA_LATE_DAYS_PER_DEDUCTION = 3;
const DHAKA_OFFSET_MIN = 6 * 60; // check-in time Asia/Dhaka hisabe
const UNPAID_LEAVE_TYPES = ["unpaid leave", "leave without pay"];
const HOME_OFFICE_PATTERN = /home/i; // work_type e "home" thakle Home Office

const MANUAL_FIELDS: (keyof ISalaryManualFields)[] = [
  "ot_days",
  "ot_amount",
  "conveyance",
  "late_fee_return",
  "other_allowance",
  "other_deduction",
];

const MONTH_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/;

const round2 = (n: number) => Math.round((Number(n) || 0) * 100) / 100;

const validateMonth = (month?: string) => {
  if (!month || !MONTH_REGEX.test(month)) {
    throw new AppError(httpStatus.BAD_REQUEST, "Invalid month, use YYYY-MM format");
  }
};

const ymdUTC = (d: Date) =>
  `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(
    d.getUTCDate()
  ).padStart(2, "0")}`;

// "YYYY-MM" -> mash er sob date ("YYYY-MM-DD")
const monthDates = (month: string) => {
  const [y, m] = month.split("-").map(Number);
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return Array.from({ length: days }, (_, i) => ymdUTC(new Date(Date.UTC(y, m - 1, i + 1))));
};

const monthRange = (month: string) => {
  const [y, m] = month.split("-").map(Number);
  return {
    start: new Date(Date.UTC(y, m - 1, 1)),
    end: new Date(Date.UTC(y, m, 0, 23, 59, 59, 999)),
  };
};

const dhakaMinutes = (ts?: Date | string) => {
  if (!ts) return null;
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return null;
  return (d.getUTCHours() * 60 + d.getUTCMinutes() + DHAKA_OFFSET_MIN) % 1440;
};

const getUserName = async (userId?: string) => {
  if (!userId) return undefined;
  const user = await User.findById(userId).select("name").lean();
  return user?.name;
};

// Advance: ei mash e koto katbe (already kata thakle sei amount)
const advanceForMonth = (advance: any, month: string) => {
  const done = (advance.deductions || []).find((d: any) => d.month === month);
  if (done) return { amount: round2(done.amount), recorded: true };

  if (advance.status !== AdvanceSalaryStatus.APPROVED) return { amount: 0, recorded: false };
  if (advance.startMonth && month < advance.startMonth) return { amount: 0, recorded: false };

  const remaining = round2(advance.remainingAmount);
  if (remaining <= 0) return { amount: 0, recorded: false };

  const isLast = advance.paidInstallments + 1 >= advance.installments;
  const amount = isLast ? remaining : Math.min(advance.deductionPerMonth, remaining);
  return { amount: round2(amount), recorded: false };
};

// Earnings / deduction / payable abar hisab (manual field change hole o)
const computeTotals = (row: ISalaryRow) => {
  row.total_earnings = round2(
    row.basic_salary +
      row.bonus +
      row.lunch_credit +
      row.conveyance +
      row.ot_amount +
      row.late_fee_return +
      row.other_allowance
  );
  row.total_deduction = round2(
    row.advance_deduction +
      row.lunch_deduction +
      row.late_fee +
      row.lwp_deduction +
      row.other_deduction
  );
  row.payable_amount = round2(row.total_earnings - row.total_deduction);
  return row;
};

const computeSheetTotals = (sheet: any) => {
  sheet.total_earnings = round2(sheet.rows.reduce((s: number, r: any) => s + r.total_earnings, 0));
  sheet.total_deduction = round2(sheet.rows.reduce((s: number, r: any) => s + r.total_deduction, 0));
  sheet.total_payable = round2(sheet.rows.reduce((s: number, r: any) => s + r.payable_amount, 0));
};

// ---------------- Main calculation ----------------
const buildRows = async (month: string, lunchCost: number, previous: any[] = []) => {
  const dates = monthDates(month);
  const { start, end } = monthRange(month);
  const today = ymdUTC(new Date()); // attendance date o UTC "YYYY-MM-DD"

  // Holiday API er din + Friday bad -> working day
  const holidays = await Holiday.find({ date: { $gte: start, $lte: end } }).select("date").lean();
  const holidaySet = new Set(holidays.map((h: any) => ymdUTC(new Date(h.date))));
  const workingDates = dates.filter((d) => {
    const day = new Date(`${d}T00:00:00Z`).getUTCDay();
    return !WEEKLY_OFF.includes(day) && !holidaySet.has(d);
  });
  const workingSet = new Set(workingDates);

  // Active employee, ei mash shesh er age join korece
  const employees = await Employee.find({
    status: { $ne: "Inactive" },
    joining_date: { $lte: end },
  })
    .sort({ employee_id: 1 })
    .lean();

  const users = await User.find({
    employee_id: { $in: employees.map((e) => e.employee_id) },
  })
    .select("_id employee_id")
    .lean();
  const userByEmpId = new Map(users.map((u: any) => [String(u.employee_id), u]));
  const userIds = users.map((u: any) => u._id);

  const [attendances, leaves, lunches, bonuses, advances] = await Promise.all([
    Attendance.find({
      user_id: { $in: userIds },
      date: { $gte: dates[0], $lte: dates[dates.length - 1] },
    }).lean(),
    Leave.find({
      employee: { $in: userIds },
      status: "approved",
      fromDate: { $lte: end },
      toDate: { $gte: start },
    }).lean(),
    Lunch.find({
      user: { $in: userIds },
      date: { $gte: dates[0], $lte: dates[dates.length - 1] },
    }).lean(),
    Bonus.find({ date: { $gte: start, $lte: end } }).lean(),
    AdvanceSalary.find({
      employee: { $in: employees.map((e) => e._id) },
      status: { $in: [AdvanceSalaryStatus.APPROVED, AdvanceSalaryStatus.COMPLETED] },
    }).lean(),
  ]);

  const prevByEmp = new Map(previous.map((r: any) => [String(r.employee), r]));

  return employees.map((emp: any) => {
    const user = userByEmpId.get(String(emp.employee_id));
    const uid = user ? String(user._id) : null;

    // --- Attendance (working day only) ---
    const myAttendance = attendances.filter(
      (a: any) => String(a.user_id) === uid && a.check_in?.timestamp && workingSet.has(a.date)
    );
    const attendanceByDate = new Map<string, any>();
    myAttendance.forEach((a: any) => {
      if (!attendanceByDate.has(a.date)) attendanceByDate.set(a.date, a);
    });

    // --- Approved leave er din (working day only) ---
    const leaveTypeByDate = new Map<string, string>();
    leaves
      .filter((l: any) => String(l.employee) === uid)
      .forEach((l: any) => {
        const from = ymdUTC(new Date(l.fromDate));
        const to = ymdUTC(new Date(l.toDate));
        workingDates.forEach((d) => {
          if (d >= from && d <= to && !leaveTypeByDate.has(d)) {
            leaveTypeByDate.set(d, String(l.leaveType || "").toLowerCase());
          }
        });
      });

    // --- Lunch "Yes" er din ---
    const lunchYes = new Set(
      lunches
        .filter((l: any) => String(l.user) === uid && l.lunch === LunchOption.YES)
        .map((l: any) => l.date)
    );

    let officeDays = 0;
    let outdoorDays = 0;
    let homeDays = 0;
    let lateCount = 0;
    let extraLateCount = 0;
    let leaveDays = 0;
    let unpaidDays = 0;
    let absentDays = 0;
    let lunchConsumed = 0;
    let lunchNotConsumed = 0;
    let lunchEligibleDays = 0;

    // [CHANGE 2026-12-07] Probation period er moddhe approved leave nile oi diner taka kata jabe
    // (unpaid leave er moto). Probation shesh er din (probation_end_date) theke normal rule.
    const probationEnd = emp.probation_end_date ? ymdUTC(new Date(emp.probation_end_date)) : null;
    const isProbationDay = (d: string) => probationEnd !== null && d < probationEnd;

    // Ek din ekta status: Present > Leave > Absent
    workingDates.forEach((d) => {
      const att = attendanceByDate.get(d);
      if (att) {
        const workType = String(att.work_type || "").trim().toLowerCase().replace(/-/g, " ");
        if (HOME_OFFICE_PATTERN.test(workType)) {
          homeDays++;
          return; // home office: lunch hisab nai
        }
        if (workType === "field") outdoorDays++;
        else officeDays++;

        if (workType === "office") {
          const mins = dhakaMinutes(att.check_in?.timestamp);
          if (mins !== null && mins > ON_TIME_LIMIT) {
            if (mins <= LATE_LIMIT) lateCount++;
            else extraLateCount++;
          }
        }

        if (workType === "office") {
          lunchEligibleDays++;
          if (lunchYes.has(d)) lunchConsumed++;
          else lunchNotConsumed++;
        }
        return;
      }

      const leaveType = leaveTypeByDate.get(d);
      if (leaveType !== undefined) {
        if (UNPAID_LEAVE_TYPES.includes(leaveType) || isProbationDay(d)) unpaidDays++;
        else leaveDays++;
        return;
      }
      // Cholti mash: aj ba samner din absent na
      if (d >= today) return;
      absentDays++;
    });

    const presentDays = officeDays + outdoorDays + homeDays;
    const lwpDays = unpaidDays + absentDays;
    const basic = round2(emp.basic_salary);
    const workingDays = workingDates.length;

    // --- Lunch ---
    // Field lunch is covered separately; this allowance applies only to office days.
    const lunchEnabled = true;
    const companyShare = round2(lunchCost / 2);
    const employeeShare = round2(Math.max(0, lunchCost - companyShare));
    const lunchCredit = round2(lunchNotConsumed * companyShare);
    const lunchDeduction = round2(lunchConsumed * employeeShare);

    // --- Bonus (Bonus module, ei mash er) ---
    const bonus = round2(
      bonuses
        .filter((b: any) => String(b.employee_id) === String(emp.employee_id))
        .reduce((s: number, b: any) => s + (Number(b.amount) || 0), 0)
    );

    // --- Advance (Advance Salary module er kisti) ---
    let advanceAmount = 0;
    let advanceId: any = null;
    let advanceRecorded = false;
    advances
      .filter((a: any) => String(a.employee) === String(emp._id))
      .forEach((a: any) => {
        const r = advanceForMonth(a, month);
        if (r.amount > 0 && !advanceId) {
          advanceAmount = r.amount;
          advanceId = a._id;
          advanceRecorded = r.recorded;
        }
      });

    // --- Leave without pay / absent: basic / working day x din ---
    const lwpDeduction =
      workingDays > 0 ? round2(Math.min(basic, (basic / workingDays) * lwpDays)) : 0;
    const lateDeductionDays = Math.floor(
      extraLateCount / EXTRA_LATE_DAYS_PER_DEDUCTION
    );
    const lateFee =
      workingDays > 0
        ? round2(Math.min(basic, (basic / workingDays) * lateDeductionDays))
        : 0;

    const prev = prevByEmp.get(String(emp._id)) || {};
    const manual: any = {};
    MANUAL_FIELDS.forEach((f) => (manual[f] = round2(prev[f] || 0)));

    const row: ISalaryRow = {
      employee: emp._id,
      user: uid ? new Types.ObjectId(uid) : null,
      employee_id: emp.employee_id,
      employee_name: emp.employee_name,
      department: emp.department,
      designation: emp.designation,
      basic_salary: basic,

      working_days: workingDays,
      present_days: presentDays,
      office_days: officeDays,
      outdoor_days: outdoorDays,
      home_office_days: homeDays,
      late_count: lateCount,
      extra_late_count: extraLateCount,
      leave_days: leaveDays,
      unpaid_leave_days: unpaidDays,
      absent_days: absentDays,
      lwp_days: lwpDays,

      lunch_enabled: lunchEnabled,
      lunch_cost: lunchCost,
      lunch_company_share: companyShare,
      lunch_consumed: lunchConsumed,
      lunch_not_consumed: lunchNotConsumed,
      lunch_eligible_days: lunchEligibleDays,
      lunch_credit: lunchCredit,
      lunch_deduction: lunchDeduction,

      bonus,
      advance_deduction: advanceAmount,
      advance_id: advanceId,
      advance_recorded: advanceRecorded,
      late_fee: lateFee,
      lwp_deduction: lwpDeduction,

      ...manual,
      remarks: prev.remarks || "",

      total_earnings: 0,
      total_deduction: 0,
      payable_amount: 0,
    };
    return computeTotals(row);
  });
};

// ---------------- Services ----------------

// Generate (notun) ba Draft regenerate — Finalized hole bondho
const generateSalarySheet = async (
  payload: { month?: string; lunchCost?: any },
  userId?: string
) => {
  const month = payload.month as string;
  validateMonth(month);

  const lunchCost =
    payload.lunchCost !== undefined && payload.lunchCost !== ""
      ? Number(payload.lunchCost)
      : DEFAULT_LUNCH_COST;
  if (Number.isNaN(lunchCost) || lunchCost < 0) {
    throw new AppError(httpStatus.BAD_REQUEST, "Invalid lunch cost");
  }

  const existing = await SalarySheet.findOne({ month });
  if (existing?.status === SalarySheetStatus.FINALIZED) {
    throw new AppError(
      httpStatus.CONFLICT,
      `Salary sheet for ${month} is already finalized`
    );
  }

  const rows = await buildRows(month, lunchCost, existing?.rows || []);
  if (!rows.length) {
    throw new AppError(httpStatus.BAD_REQUEST, "No active employee found for this month");
  }

  const generatedBy = { user: userId, name: await getUserName(userId), date: new Date() };
  const sheet: any = existing || new SalarySheet({ month });
  sheet.rows = rows;
  sheet.working_days = rows[0]?.working_days || 0;
  sheet.lunch_cost = lunchCost;
  sheet.status = SalarySheetStatus.DRAFT;
  sheet.generatedBy = generatedBy;
  computeSheetTotals(sheet);

  try {
    await sheet.save();
  } catch (err: any) {
    // same time e duto generate hole unique index
    if (err?.code === 11000) {
      throw new AppError(httpStatus.CONFLICT, `Salary sheet for ${month} already exists`);
    }
    throw err;
  }
  return sheet;
};

const getSalarySheets = async (query: { month?: string; year?: string }) => {
  const filter: any = {};
  if (query.month) {
    validateMonth(query.month);
    filter.month = query.month;
  } else if (query.year) {
    filter.month = { $regex: `^${String(query.year).replace(/\D/g, "")}-` };
  }

  return await SalarySheet.find(filter)
    .select("-rows")
    .sort({ month: -1 })
    .lean();
};

const getSalarySheetByMonth = async (month: string) => {
  validateMonth(month);
  return await SalarySheet.findOne({ month }).lean();
};

const findSheetOrThrow = async (id: string, session?: mongoose.ClientSession) => {
  if (!Types.ObjectId.isValid(id)) {
    throw new AppError(httpStatus.BAD_REQUEST, "Invalid salary sheet id");
  }
  const sheet = await SalarySheet.findById(id).session(session || null);
  if (!sheet) throw new AppError(httpStatus.NOT_FOUND, "Salary sheet not found");
  return sheet;
};

const updateSalarySheet = async (
  id: string,
  payload: { month?: string; lunchCost?: unknown },
  userId?: string
) => {
  const sheet: any = await findSheetOrThrow(id);
  if (sheet.status === SalarySheetStatus.FINALIZED) {
    throw new AppError(httpStatus.BAD_REQUEST, "Finalized salary sheet cannot be edited");
  }

  const month = payload.month as string;
  validateMonth(month);
  if (payload.lunchCost === undefined || payload.lunchCost === null || payload.lunchCost === "") {
    throw new AppError(httpStatus.BAD_REQUEST, "Lunch cost is required");
  }
  const lunchCost = Number(payload.lunchCost);
  if (!Number.isFinite(lunchCost) || lunchCost < 0) {
    throw new AppError(httpStatus.BAD_REQUEST, "Invalid lunch cost");
  }

  const existingMonth = await SalarySheet.findOne({ month }).select("_id").lean();
  if (existingMonth && String(existingMonth._id) !== String(sheet._id)) {
    throw new AppError(httpStatus.CONFLICT, `Salary sheet for ${month} already exists`);
  }

  const rows = await buildRows(month, lunchCost, sheet.rows || []);
  if (!rows.length) {
    throw new AppError(httpStatus.BAD_REQUEST, "No active employee found for this month");
  }

  sheet.month = month;
  sheet.rows = rows;
  sheet.working_days = rows[0]?.working_days || 0;
  sheet.lunch_cost = lunchCost;
  sheet.generatedBy = {
    user: userId,
    name: await getUserName(userId),
    date: new Date(),
  };
  computeSheetTotals(sheet);

  try {
    await sheet.save();
  } catch (err: any) {
    if (err?.code === 11000) {
      throw new AppError(httpStatus.CONFLICT, `Salary sheet for ${month} already exists`);
    }
    throw err;
  }
  return sheet;
};

// Admin: ek row er manual field (OT, Conv., Late fee, remarks ...) update
const updateSalaryRow = async (id: string, employeeId: string, payload: any) => {
  const sheet: any = await findSheetOrThrow(id);
  if (sheet.status === SalarySheetStatus.FINALIZED) {
    throw new AppError(httpStatus.BAD_REQUEST, "Finalized salary sheet cannot be edited");
  }

  const row = sheet.rows.find((r: any) => String(r.employee) === String(employeeId));
  if (!row) throw new AppError(httpStatus.NOT_FOUND, "Employee not found in this salary sheet");

  MANUAL_FIELDS.forEach((f) => {
    if (payload[f] === undefined) return;
    const value = payload[f] === "" ? 0 : Number(payload[f]);
    if (Number.isNaN(value) || value < 0) {
      throw new AppError(httpStatus.BAD_REQUEST, `${f} must be a positive number`);
    }
    row[f] = round2(value);
  });
  if (payload.remarks !== undefined) row.remarks = String(payload.remarks);

  computeTotals(row);
  computeSheetTotals(sheet);
  sheet.markModified("rows");
  await sheet.save();
  return sheet;
};

// Finalize: sheet lock + advance er kisti kata (transaction e, ek bar-i)
const finalizeSalarySheet = async (id: string, userId?: string) => {
  const userName = await getUserName(userId);
  const session = await mongoose.startSession();
  try {
    let result: any;
    await session.withTransaction(async () => {
      const sheet: any = await findSheetOrThrow(id, session);
      if (sheet.status === SalarySheetStatus.FINALIZED) {
        throw new AppError(httpStatus.CONFLICT, "Salary sheet already finalized");
      }

      for (const row of sheet.rows) {
        if (!row.advance_id || row.advance_recorded || row.advance_deduction <= 0) continue;

        const advance: any = await AdvanceSalary.findById(row.advance_id).session(session);
        if (!advance) continue;

        // already kata thakle abar katbo na
        if (advance.deductions.some((d: any) => d.month === sheet.month)) {
          row.advance_recorded = true;
          continue;
        }
        if (advance.status !== AdvanceSalaryStatus.APPROVED) {
          throw new AppError(
            httpStatus.CONFLICT,
            `Advance of ${row.employee_name} is ${advance.status}. Regenerate the sheet.`
          );
        }

        const remaining = round2(advance.remainingAmount);
        const amount = round2(Math.min(row.advance_deduction, remaining));
        if (amount <= 0) continue;

        advance.deductions.push({
          month: sheet.month,
          amount,
          date: new Date(),
          note: `Salary sheet ${sheet.month}`,
        });
        advance.paidInstallments += 1;
        advance.paidAmount = round2(advance.paidAmount + amount);
        advance.remainingAmount = round2(remaining - amount);
        if (advance.remainingAmount <= 0) {
          advance.remainingAmount = 0;
          advance.status = AdvanceSalaryStatus.COMPLETED;
        }
        await advance.save({ session });

        row.advance_deduction = amount;
        row.advance_recorded = true;
        computeTotals(row);
      }

      computeSheetTotals(sheet);
      sheet.status = SalarySheetStatus.FINALIZED;
      sheet.finalizedBy = { user: userId, name: userName, date: new Date() };
      sheet.markModified("rows");
      await sheet.save({ session });
      result = sheet;
    });
    return result;
  } finally {
    await session.endSession();
  }
};

// Save chara hisab (preview / test)
const previewSalarySheet = async (month: string, lunchCostRaw?: any) => {
  validateMonth(month);
  const lunchCost =
    lunchCostRaw !== undefined && lunchCostRaw !== "" ? Number(lunchCostRaw) : DEFAULT_LUNCH_COST;
  if (Number.isNaN(lunchCost) || lunchCost < 0) {
    throw new AppError(httpStatus.BAD_REQUEST, "Invalid lunch cost");
  }
  const existing = await SalarySheet.findOne({ month }).select("rows").lean();
  const rows = await buildRows(month, lunchCost, existing?.rows || []);
  const sheet: any = { month, lunch_cost: lunchCost, working_days: rows[0]?.working_days || 0, rows };
  computeSheetTotals(sheet);
  return sheet;
};

// Shudhu Draft delete kora jabe
const deleteSalarySheet = async (id: string) => {
  const sheet = await findSheetOrThrow(id);
  if (sheet.status === SalarySheetStatus.FINALIZED) {
    throw new AppError(httpStatus.BAD_REQUEST, "Finalized salary sheet cannot be deleted");
  }
  await sheet.deleteOne();
  return sheet;
};

export const SalarySheetService = {
  generateSalarySheet,
  getSalarySheets,
  getSalarySheetByMonth,
  updateSalarySheet,
  previewSalarySheet,
  updateSalaryRow,
  finalizeSalarySheet,
  deleteSalarySheet,
};
