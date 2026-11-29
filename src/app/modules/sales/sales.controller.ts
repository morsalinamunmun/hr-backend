import { Request, Response } from "express";
import { catchAsync } from "../../utils/catchAsync";
import { SalesService } from "./sales.service";

const getSalesRecords = catchAsync(async (req: Request, res: Response) => {
  const result = await SalesService.getSalesRecords(req.query);
  res.json({ success: true, data: result });
});

const createSalesRecord = catchAsync(async (req: Request, res: Response) => {
  const result = await SalesService.createSalesRecord(req.body || {});
  res.status(201).json({
    success: true,
    message: "Sales record created successfully",
    data: result,
  });
});

const importSpreadsheetSales = catchAsync(
  async (_req: Request, res: Response) => {
    const result = await SalesService.importSpreadsheetSales();
    res.json({
      success: true,
      message: "Google Sheets sales imported successfully",
      data: result,
    });
  },
);

export const SalesController = {
  getSalesRecords,
  createSalesRecord,
  importSpreadsheetSales,
};
