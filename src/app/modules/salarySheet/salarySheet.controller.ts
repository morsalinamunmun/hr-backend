import { Request, Response } from "express";
import { catchAsync } from "../../utils/catchAsync";
import { SalarySheetService } from "./salarySheet.service";

const generateSalarySheet = catchAsync(async (req: Request, res: Response) => {
  const result = await SalarySheetService.generateSalarySheet(
    req.body || {},
    req.user?.userId
  );

  res.status(201).json({
    success: true,
    message: "Salary sheet generated successfully",
    data: result,
  });
});

const getSalarySheets = catchAsync(async (req: Request, res: Response) => {
  const result = await SalarySheetService.getSalarySheets(
    req.query as { month?: string; year?: string }
  );

  res.json({
    success: true,
    data: result,
  });
});

const getSalarySheetByMonth = catchAsync(async (req: Request, res: Response) => {
  const result = await SalarySheetService.getSalarySheetByMonth(req.params.month);

  res.json({
    success: true,
    data: result,
  });
});

const updateSalarySheet = catchAsync(async (req: Request, res: Response) => {
  const result = await SalarySheetService.updateSalarySheet(
    req.params.id,
    req.body || {},
    req.user?.userId
  );

  res.json({
    success: true,
    message: "Salary sheet updated successfully",
    data: result,
  });
});

const previewSalarySheet = catchAsync(async (req: Request, res: Response) => {
  const result = await SalarySheetService.previewSalarySheet(
    req.query.month as string,
    req.query.lunchCost as string | undefined
  );

  res.json({
    success: true,
    data: result,
  });
});

const updateSalaryRow = catchAsync(async (req: Request, res: Response) => {
  const result = await SalarySheetService.updateSalaryRow(
    req.params.id,
    req.params.employeeId,
    req.body || {}
  );

  res.json({
    success: true,
    message: "Salary row updated successfully",
    data: result,
  });
});

const finalizeSalarySheet = catchAsync(async (req: Request, res: Response) => {
  const result = await SalarySheetService.finalizeSalarySheet(
    req.params.id,
    req.user?.userId
  );

  res.json({
    success: true,
    message: "Salary sheet finalized successfully",
    data: result,
  });
});

const deleteSalarySheet = catchAsync(async (req: Request, res: Response) => {
  await SalarySheetService.deleteSalarySheet(req.params.id);

  res.json({
    success: true,
    message: "Salary sheet deleted successfully",
    data: null,
  });
});

export const SalarySheetController = {
  generateSalarySheet,
  getSalarySheets,
  getSalarySheetByMonth,
  updateSalarySheet,
  previewSalarySheet,
  updateSalaryRow,
  finalizeSalarySheet,
  deleteSalarySheet,
};
