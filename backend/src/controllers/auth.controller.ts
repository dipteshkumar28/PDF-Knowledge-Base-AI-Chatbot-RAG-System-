import { Request, Response } from "express";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { User } from "../models/User";
import { env } from "../config/env";
import { ApiError } from "../utils/ApiError";
import { asyncHandler } from "../utils/asyncHandler";

const credentialsSchema = z.object({
  email: z.string().email("A valid email is required"),
  password: z.string().min(6, "Password must be at least 6 characters"),
});

const signupSchema = credentialsSchema.extend({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(80),
});

function signToken(user: { _id: unknown; name: string; email: string; role: string }) {
  return jwt.sign(
    { id: String(user._id), name: user.name || "", email: user.email, role: user.role },
    env.jwtSecret,
    { expiresIn: env.jwtExpiresIn } as jwt.SignOptions
  );
}

export const signup = asyncHandler(async (req: Request, res: Response) => {
  const parsed = signupSchema.safeParse(req.body);
  if (!parsed.success) {
    throw ApiError.badRequest("Invalid signup payload", parsed.error.flatten());
  }
  const { name, email, password } = parsed.data;

  const existing = await User.findOne({ email });
  if (existing) {
    throw ApiError.conflict("An account with this email already exists");
  }

  const user = await User.create({ name, email, password, role: "admin" });
  const token = signToken(user);

  res.status(201).json({
    success: true,
    message: "Account created successfully",
    data: { token, user: { id: user._id, name: user.name, email: user.email, role: user.role } },
  });
});

export const login = asyncHandler(async (req: Request, res: Response) => {
  const parsed = credentialsSchema.safeParse(req.body);
  if (!parsed.success) {
    throw ApiError.badRequest("Invalid login payload", parsed.error.flatten());
  }
  const { email, password } = parsed.data;

 const user = await User.findOne({ email }).select("+password +name +email +role");
  if (!user || !(await user.comparePassword(password))) {
    throw ApiError.unauthorized("Invalid email or password");
  }

  const token = signToken(user);
  res.json({
    success: true,
    message: "User logged in successfully",
    data: { token, user: { id: user._id, name: user.name, email: user.email, role: user.role } },
  });
});
