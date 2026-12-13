import { StatusCodes } from "http-status-codes";
import type { NextFunction, Request, Response } from "express";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "../db/db";
import { userRoles } from "../db/schemas/userRoles";

type Roles = "STAFF" | "TEACHER" | "COMMANDER" | "SYSTEM_ADMIN";

// Allows the request only if the logged-in user has at least one of the given roles.
// Must run after the auth middleware, which sets req.user.

export const requireRole =
  (...allowedRoles: Roles[]) =>
  async (req: Request, res: Response, next: NextFunction) => {
    const userId = req.user?.user_id;
    if (!userId) {
      res
        .status(StatusCodes.UNAUTHORIZED)
        .json({ success: false, message: "Please authenticate" });
      return;
    }

    try {
      const [role] = await db
        .select()
        .top(1)
        .from(userRoles)
        .where(
          and(
            eq(userRoles.user_id, userId),
            inArray(userRoles.roleCode, allowedRoles),
          ),
        );

      if (!role) {
        res.status(StatusCodes.FORBIDDEN).json({
          success: false,
          message: "You do not have permission to perform this action",
        });
        return;
      }

      next();
    } catch (error) {
      console.error("Role check failed:", error);
      res
        .status(StatusCodes.INTERNAL_SERVER_ERROR)
        .json({ success: false, message: "Authorization failed" });
    }
  };
