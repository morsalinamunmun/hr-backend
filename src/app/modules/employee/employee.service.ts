// employee.service.ts

import { Employee } from "./employee.model";
import { IEmployee } from "./employee.interface";

// Create Employee
// const createEmployee = async (payload: IEmployee) => {
//    // Email duplicate check আগে করো
//   const existingEmail = await Employee.findOne({
//     email: payload.email,
//   });

//   if (existingEmail) {
//     return { success: false, message: "Email already exists" };
//   }
//    // Last employee বের করো
//   const lastEmployee = await Employee.findOne()
//     .sort({ createdAt: -1 })
//     .select("employee_id");

//   let newEmployeeId = "250063"; // default starting

//   if (lastEmployee?.employee_id) {
//     const lastIdNumber = parseInt(lastEmployee.employee_id);
//     newEmployeeId = String(lastIdNumber + 1);
//   }

//   payload.employee_id = newEmployeeId;

//   const result = await Employee.create(payload);

//   return {
//     success: true,
//     message: "Employee created successfully",
//     data: result,
//   };
// };

// ---- Probation helper ----
// probation_period (month) + joining_date theke probation_end_date auto hisab hoy
const addMonths = (date: Date, months: number) => {
  const d = new Date(date);
  d.setMonth(d.getMonth() + months);
  return d;
};

const applyProbation = (
  payload: Partial<IEmployee>,
  existing?: Partial<IEmployee> | null
): string | null => {
  const touched =
    payload.probation_period !== undefined ||
    payload.joining_date !== undefined ||
    payload.probation_end_date !== undefined;
  if (!touched) return null;

  const rawPeriod =
    payload.probation_period !== undefined
      ? payload.probation_period
      : existing?.probation_period;
  const period =
    rawPeriod === undefined || rawPeriod === null || String(rawPeriod) === ""
      ? 0
      : Number(rawPeriod);

  if (Number.isNaN(period) || period < 0 || period > 24) {
    return "Probation period must be between 0 and 24 months";
  }
  if (payload.probation_period !== undefined) payload.probation_period = period;

  if (period === 0) {
    if (payload.probation_period !== undefined) {
      // probation nai
      (payload as { probation_end_date?: Date | null }).probation_end_date = null;
      payload.probation_status = "Not Applicable";
    }
    return null;
  }

  const joining = payload.joining_date || existing?.joining_date;
  if (!payload.probation_end_date && joining) {
    const joinDate = new Date(joining);
    if (Number.isNaN(joinDate.getTime())) return "Invalid joining date";
    payload.probation_end_date = addMonths(joinDate, period);
  }

  // Status client na dile end date dekhe auto: date par hoye gele "Confirmed"
  if (!payload.probation_status && payload.probation_end_date) {
    payload.probation_status =
      new Date(payload.probation_end_date) <= new Date()
        ? "Confirmed"
        : "On Probation";
  }
  return null;
};

// Jader probation end date par hoye geche kintu ekhono "On Probation", tader auto "Confirmed"
const syncProbationStatus = async () => {
  await Employee.updateMany(
    { probation_status: "On Probation", probation_end_date: { $lte: new Date() } },
    { $set: { probation_status: "Confirmed" } }
  );
};

const createEmployee = async (payload: IEmployee) => {
  const probationError = applyProbation(payload);
  if (probationError) {
    return { success: false, message: probationError };
  }

  const existingEmail = await Employee.findOne({
    email: payload.email,
  });

  if (existingEmail) {
    return { success: false, message: "Email already exists" };
  }

  // employee_id duplicate check
  const existingEmployeeId = await Employee.findOne({
    employee_id: payload.employee_id,
  });

  if (existingEmployeeId) {
    return { success: false, message: "Employee ID already exists" };
  }

  const result = await Employee.create(payload);

  return {
    success: true,
    message: "Employee created successfully",
    data: result,
  };
};

// Get All Employees with Pagination
// [CHANGE 2026-11-26] ager code:
// const getAllEmployees = async (page = 1, limit = 10) => {
//   ...
//   const total = await Employee.countDocuments();
//   const employees = await Employee.find()
// status: default (na dile) shudhu Active (Inactive system e kothao asbe na),
// "Inactive" = shudhu Inactive, "all" = shob (Employees page filter er jonno)
const getAllEmployees = async (page = 1, limit = 10, status?: string) => {
  const skip = (page - 1) * limit;
  await syncProbationStatus();
  const filter: Record<string, unknown> =
    status === "all"
      ? {}
      : status === "Inactive"
        ? { status: "Inactive" }
        : { status: { $ne: "Inactive" } }; // status field na thakle o Active dhora
  const total = await Employee.countDocuments(filter);
  const employees = await Employee.find(filter)
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit);

  return {
    success: true,
    data: employees,
    pagination: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    },
  };
};

// Get Single Employee
const getSingleEmployee = async (id: string) => {
  await syncProbationStatus();
  const result = await Employee.findById(id);

  if (!result) {
    return { success: false, message: "Employee not found" };
  }

  return {
    success: true,
    data: result,
  };
};

// Update Employee
const updateEmployee = async (id: string, payload: Partial<IEmployee>) => {
  if (
    payload.probation_period !== undefined ||
    payload.joining_date !== undefined ||
    payload.probation_end_date !== undefined
  ) {
    const existing = await Employee.findById(id)
      .select("joining_date probation_period")
      .lean();
    const probationError = applyProbation(payload, existing);
    if (probationError) {
      return { success: false, message: probationError };
    }
  }

  // [CHANGE 2026-11-23] Ager code (probation status sync er jonno bodlano):
  // const result = await Employee.findByIdAndUpdate(id, payload, {
  //   new: true,
  // });
  await Employee.findByIdAndUpdate(id, payload);
  await syncProbationStatus();
  const result = await Employee.findById(id);

  if (!result) {
    return { success: false, message: "Employee not found" };
  }

  return {
    success: true,
    message: "Employee updated successfully",
    data: result,
  };
};

export const EmployeeService = {
  createEmployee,
  getAllEmployees,
  getSingleEmployee,
  updateEmployee,
};