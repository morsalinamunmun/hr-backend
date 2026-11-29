import { Schema, model } from "mongoose";
import {
  ISalaryRow,
  ISalarySheet,
  SalarySheetStatus,
} from "./salarySheet.interface";

const num = { type: Number, default: 0 };

const ActionBySchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: "User" },
    name: String,
    date: Date,
  },
  { _id: false }
);

const SalaryRowSchema = new Schema<ISalaryRow>(
  {
    employee: { type: Schema.Types.ObjectId, ref: "Employee", required: true },
    user: { type: Schema.Types.ObjectId, ref: "User", default: null },
    employee_id: { type: String, required: true },
    employee_name: { type: String, required: true },
    department: String,
    designation: String,

    basic_salary: num,

    working_days: num,
    present_days: num,
    office_days: num,
    outdoor_days: num,
    home_office_days: num,
    late_count: num,
    extra_late_count: num,
    leave_days: num,
    unpaid_leave_days: num,
    absent_days: num,
    lwp_days: num,

    lunch_enabled: { type: Boolean, default: true },
    lunch_cost: num,
    lunch_company_share: num,
    lunch_consumed: num,
    lunch_not_consumed: num,
    lunch_eligible_days: num,
    lunch_credit: num,
    lunch_deduction: num,

    bonus: num,
    ot_days: num,
    ot_amount: num,
    conveyance: num,
    late_fee_return: num,
    other_allowance: num,
    total_earnings: num,

    advance_deduction: num,
    advance_id: { type: Schema.Types.ObjectId, ref: "AdvanceSalary", default: null },
    advance_recorded: { type: Boolean, default: false },
    late_fee: num,
    lwp_deduction: num,
    other_deduction: num,
    total_deduction: num,

    payable_amount: num,
    remarks: { type: String, trim: true },
  },
  { _id: false }
);

const SalarySheetSchema = new Schema<ISalarySheet>(
  {
    month: {
      type: String,
      required: [true, "Month is required"],
      match: [/^\d{4}-(0[1-9]|1[0-2])$/, "Month must be YYYY-MM"],
    },
    status: {
      type: String,
      enum: Object.values(SalarySheetStatus),
      default: SalarySheetStatus.DRAFT,
    },
    working_days: num,
    lunch_cost: num,
    rows: { type: [SalaryRowSchema], default: [] },

    total_earnings: num,
    total_deduction: num,
    total_payable: num,

    generatedBy: ActionBySchema,
    finalizedBy: ActionBySchema,
  },
  { timestamps: true }
);

// Ek mash er ekta-i salary sheet (duplicate generate bondho)
SalarySheetSchema.index({ month: 1 }, { unique: true });

export const SalarySheet = model<ISalarySheet>("SalarySheet", SalarySheetSchema);
