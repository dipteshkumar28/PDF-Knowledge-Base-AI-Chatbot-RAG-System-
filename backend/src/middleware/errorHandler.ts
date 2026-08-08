import { Request, Response, NextFunction } from "express";
import { ApiError } from "../utils/ApiError";
import { MulterError } from "multer";

export function notFoundHandler(req: Request, res: Response) {
  res.status(404).json({ success: false, message: `Route not found: ${req.method} ${req.originalUrl}` });
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function errorHandler(err: unknown, req: Request, res: Response, next: NextFunction) {
  if (err instanceof ApiError) {
    return res.status(err.statusCode).json({
      success: false,
      message: err.message,
      details: err.details,
    });
  }

  if (err instanceof MulterError) {
    const message =
      err.code === "LIMIT_FILE_SIZE" ? "File too large" : `Upload error: ${err.message}`;
    return res.status(400).json({ success: false, message });
  }

  console.error("[Unhandled Error]", err);
  return res.status(500).json({
    success: false,
    message: "Something went wrong. Please try again later.",
  });
}
