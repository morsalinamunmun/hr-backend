import { Request, Response } from "express";
import { catchAsync } from "../../utils/catchAsync";
import { IncrementCompletionService } from "./incrementCompletion.service";

const getAllIncrementCompletions = catchAsync(
  async (req: Request, res: Response) => {
    const data =
      await IncrementCompletionService.getIncrementCompletionsForViewer(
        req.user
          ? {
              userId: String(req.user.userId || req.user._id || ""),
              email:
                typeof req.user.email === "string"
                  ? req.user.email
                  : undefined,
              role: String(req.user.role || ""),
            }
          : undefined
      );

    res.json({ success: true, data });
  }
);

const createIncrementCompletion = catchAsync(
  async (req: Request, res: Response) => {
    const data = await IncrementCompletionService.createIncrementCompletion(
      req.body
    );

    res.status(201).json({ success: true, data });
  }
);

export const IncrementCompletionController = {
  getAllIncrementCompletions,
  createIncrementCompletion,
};
