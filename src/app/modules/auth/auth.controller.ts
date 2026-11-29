
/* eslint-disable @typescript-eslint/no-unused-vars */
import { NextFunction, Request, Response } from "express"
import httpStatus from "http-status-codes"
import { catchAsync } from "../../utils/catchAsync"
import { sendResponse } from "../../utils/sendResponse"
import { AuthServices } from "./auth.service"

const credentialsLogin = catchAsync(async (req: Request, res: Response, next: NextFunction) => {
    const loginInfo = await AuthServices.credentialsLogin(req.body)

    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: "User Logged In Successfully",
        data: loginInfo,
    })
})

const refreshSession = catchAsync(async (req: Request, res: Response, next: NextFunction) => {
    const rawToken = req.headers.authorization || req.body?.token
    const sessionInfo = await AuthServices.refreshSession(rawToken)

    sendResponse(res, {
        success: true,
        statusCode: httpStatus.OK,
        message: "Session refreshed successfully",
        data: sessionInfo,
    })
})

export const AuthController = {
    credentialsLogin,
    refreshSession,
}