import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { env } from "../config/env";
import { ApiError } from "../utils/ApiError";

export interface AuthedRequest extends Request {
  user?: { id: string; name: string; email: string; role: string };
}

export function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith("Bearer ")) {
    return next(ApiError.unauthorized("Missing or invalid Authorization header"));
  }
  const token = header.split(" ")[1];
  try {
    const payload = jwt.verify(token, env.jwtSecret) as {
      id: string;
      name: string;
      email: string;
      role: string;
    };
    req.user = payload;
    next();
  } catch (err) {
    return next(ApiError.unauthorized("Invalid or expired token"));
  }
}
