import { Types } from "mongoose";

export enum SalarySheetStatus {
  DRAFT = "Draft",
  FINALIZED = "Finalized",
}

// Admin hate deya field (sheet e edit kora jay, regenerate e thake)
export interface ISalaryManualFields {
  ot_days: number;
  ot_amount: number;
  conveyance: number; // Conv. & Mobile
  late_fee_return: number;
  other_allowance: number;
  other_deduction: number;
  remarks?: string;
}

// Ek employee er ek mash er salary (generate er somoy snapshot)
export interface ISalaryRow extends ISalaryManualFields {
  employee: Types.ObjectId | string; // Employee _id
  user?: Types.ObjectId | string | null; // User _id (attendance/lunch/leave)
  employee_id: string;
  employee_name: string;
  department: string;
  designation: string;

  basic_salary: number;

  // Attendance summary
  working_days: number;
  present_days: number;
  office_days: number;
  outdoor_days: number; // work_type = field
  home_office_days: number;
  late_count: number; // 9:01 - 9:15
  extra_late_count: number; // 9:16+
  leave_days: number; // approved paid leave
  unpaid_leave_days: number; // approved "Unpaid Leave"
  absent_days: number;
  lwp_days: number; // unpaid leave + absent

  // Lunch
  lunch_enabled: boolean;
  lunch_cost: number; // per day total (e.g. 80)
  lunch_company_share: number; // per day company contribution (e.g. 40)
  lunch_consumed: number; // present day e lunch Yes
  lunch_not_consumed: number; // present day e lunch nai
  lunch_eligible_days: number;
  lunch_credit: number; // not consumed x company share (earning)
  lunch_deduction: number; // consumed x employee share (deduction)

  // Earnings
  bonus: number;
  total_earnings: number;

  // Deductions
  advance_deduction: number;
  advance_id?: Types.ObjectId | string | null;
  advance_recorded: boolean; // finalize e advance er kisti kata hoyeche kina
  late_fee: number;
  lwp_deduction: number;
  total_deduction: number;

  payable_amount: number;
}

export interface ISalarySheet {
  month: string; // "YYYY-MM"
  status: SalarySheetStatus;
  working_days: number;
  lunch_cost: number;
  rows: ISalaryRow[];

  total_earnings: number;
  total_deduction: number;
  total_payable: number;

  generatedBy?: { user?: Types.ObjectId | string; name?: string; date?: Date };
  finalizedBy?: { user?: Types.ObjectId | string; name?: string; date?: Date };
}
