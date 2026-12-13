import type { Request, Response } from "express";
import { StatusCodes } from "http-status-codes";
import { db } from "../db/db";
import { users } from "../db/schemas/users";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { eq, like, or } from "drizzle-orm";
import { userRoles } from "../db/schemas/userRoles";
import { UserService } from "../services/userService";
import nodemailer from "nodemailer";
import crypto from "node:crypto";

const TOKEN_EXPIRES_IN = "1d";
const TOKEN_COOKIE_NAME = "token";
const GET_LIMIT = 20;
const RESET_CODE_TTL_MS = 10 * 60 * 1000; // 10 minutes
const MIN_PASSWORD_LENGTH = 7;

const tokenCookieOptions = {
  httpOnly: false, // Not httpOnly: the frontend reads it and sends it as "Authorization: Bearer ..."
  secure: false, // Set to true if we'll use HTTPS
  sameSite: "lax" as const,
  path: "/",
  maxAge: 24 * 60 * 60 * 1000, // 1 day
};

export class UserController {
  // POST create new user
  static async createUser(req: Request, res: Response): Promise<void> {
    try {
      const userData = req.body;

      await UserService.createUser({
        username: userData.username,
        password: userData.password,
        full_name: userData.full_name,
        personal_number: userData.personal_number,
        email: userData.email,
        phone: userData.phone,
        position_title: userData.position_title,
        rank: userData.rank,
        service_type: userData.service_type,
        wants_teacher: userData.wants_teacher === true,
      });

      res.status(StatusCodes.CREATED).json({
        success: true,
        message: "User created successfully",
      });
    } catch (error: any) {
      const message = error.cause?.message ?? error.message ?? "";

      if (message.includes("Violation of UNIQUE")) {
        res.status(StatusCodes.CONFLICT).json({
          success: false,
          message: "A user with these details already exists.",
        });
        return;
      }

      res.status(StatusCodes.INTERNAL_SERVER_ERROR).json({
        success: false,
        error: "Failed to create a user",
        message: error instanceof Error ? error.message : "Unknown error",
      });
    }
  }

  // POST login user, returns a JWT
  static async loginUser(req: Request, res: Response): Promise<void> {
    try {
      const { username, password } = req.body ?? {};

      if (
        typeof username !== "string" ||
        typeof password !== "string" ||
        !username ||
        !password
      ) {
        res.status(StatusCodes.BAD_REQUEST).json({
          success: false,
          message: "Username and password are required.",
        });
        return;
      }

      const [user] = await db
        .select()
        .top(1)
        .from(users)
        .where(eq(users.username, username.trim()));

      const passwordMatches = await bcrypt.compare(
        password,
        user?.password_hash ?? "",
      );

      // Same response for unknown username and wrong password
      if (!user || !passwordMatches) {
        res.status(StatusCodes.UNAUTHORIZED).json({
          success: false,
          message: "Invalid username or password.",
        });
        return;
      }

      if (!user.is_active) {
        res.status(StatusCodes.FORBIDDEN).json({
          success: false,
          message: "This account is disabled.",
        });
        return;
      }

      const token = jwt.sign(
        { userId: user.user_id, username: user.username },
        process.env.JWT_SECRET!,
        { expiresIn: TOKEN_EXPIRES_IN },
      );

      // safe user is the user without the password
      const { password_hash, ...safeUser } = user;

      res.cookie(TOKEN_COOKIE_NAME, token, tokenCookieOptions);
      res.status(StatusCodes.OK).json({
        success: true,
        message: "Logged in successfully",
        token,
        user: safeUser,
      });
    } catch (error) {
      console.error("Login failed:", error);
      res.status(StatusCodes.INTERNAL_SERVER_ERROR).json({
        success: false,
        message: "Failed to log in",
      });
    }
  }

  // POST logoutUser clears the cookie
  static async logoutUser(req: Request, res: Response): Promise<void> {
    // Options must match the ones used when setting it, or the browser keeps it
    const { maxAge, ...clearOptions } = tokenCookieOptions;
    res.clearCookie(TOKEN_COOKIE_NAME, clearOptions);
    res.status(StatusCodes.OK).json({
      success: true,
      message: "Logged out successfully",
    });
  }

  // GET the logged in user
  // The auth middleware already loaded a fresh copy from the DB (without the password hash)
  static async getUser(req: Request, res: Response): Promise<void> {
    res.status(StatusCodes.OK).json({ success: true, user: req.user });
  }

  // GET users
  static async searchUsers(req: Request, res: Response): Promise<void> {
    try {
      const query = typeof req.query.q === "string" ? req.query.q.trim() : "";

      // Return empty array or all users (paginated) if no search term is provided
      if (!query) {
        res.status(StatusCodes.OK).json({
          success: true,
          users: [],
          message: "no term was provided",
        });
        return;
      }

      const searchPattern = `%${query}%`;

      const matchedUsers = await db
        .select({
          id: users.user_id,
          username: users.username,
          email: users.email,
        })
        .from(users)
        .where(
          or(
            like(users.username, searchPattern),
            like(users.email, searchPattern),
          ),
        )
        .orderBy(users.username)
        .offset(0)
        .fetch(GET_LIMIT);

      res.json({ success: true, users: matchedUsers });
    } catch (error) {
      console.error("Error searching users:", error);
      res.status(StatusCodes.INTERNAL_SERVER_ERROR).json({
        success: false,
        error: "Internal server error",
        message: error instanceof Error ? error.message : "Unknown error",
      });
    }
  }

  // GET user by user id
  static async getUserById(req: Request, res: Response): Promise<void> {
    const userId = Number(req.params.userId);
    // Validate that it is a real number
    if (!userId || Number.isNaN(userId)) {
      res
        .status(StatusCodes.BAD_REQUEST)
        .json({ success: false, error: "Invalid or missing user ID" });
      return;
    }
    try {
      const [user] = await db
        .select()
        .from(users)
        .where(eq(users.user_id, userId));
      if (!user) {
        res.status(StatusCodes.NOT_FOUND).json({
          success: false,
          message: "user with this id doesnt exist.",
        });
        return;
      }
      res.status(StatusCodes.OK).json({
        success: true,
        user,
      });
    } catch (error) {
      console.error("Error getting user:", error);
      res.status(StatusCodes.INTERNAL_SERVER_ERROR).json({
        success: false,
        error: "Internal server error",
        message: error instanceof Error ? error.message : "Unknown error",
      });
    }
  }

  // POST Request the Reset Code - emails a 6-digit code valid for 10 minutes
  static async requestResetCode(req: Request, res: Response): Promise<void> {
    const { email } = req.body ?? {};

    if (typeof email !== "string" || !email.trim()) {
      res
        .status(StatusCodes.BAD_REQUEST)
        .json({ success: false, message: "Email is required." });
      return;
    }

    // Same answer whether or not the email exists, so this endpoint can't be
    // used to find out which emails are registered
    const genericResponse = {
      success: true,
      message: "If that account exists, a reset code has been sent.",
    };

    try {
      const [user] = await db
        .select({ user_id: users.user_id, email: users.email })
        .top(1)
        .from(users)
        .where(eq(users.email, email.trim()));

      if (!user) {
        res.status(StatusCodes.OK).json(genericResponse);
        return;
      }

      // Random 6-digit code; padStart keeps codes like "004213" at 6 digits
      const code = crypto.randomInt(0, 1_000_000).toString().padStart(6, "0");

      // Store only the hash - a new request overwrites any older code
      await db
        .update(users)
        .set({
          reset_code_hash: UserService.hashResetCode(code),
          reset_code_expires: new Date(Date.now() + RESET_CODE_TTL_MS),
        })
        .where(eq(users.user_id, user.user_id));

      const transporter = nodemailer.createTransport({
        service: "gmail",
        auth: {
          user: process.env.EMAIL_USER,
          pass: process.env.EMAIL_PASS,
        },
      });

      const mailOptions = {
        to: user.email,
        from: process.env.EMAIL_USER,
        subject: "בקשה לאתחול סיסמה",
        text: `הודעה זו נשלחה מכיוון שאת/ה או מישהו אחר ביקשו לאתחל את הסיסמה של חשבונך לאתר ניהול מורים.\n\n
            הקוד שלך הוא:\n\n
            ${code}\n\n
            במידה ולא ביקשתם לשנות סיסמה, אנא התעלמו מהודעה זו`,
      };

      await transporter.sendMail(mailOptions);
      res.status(StatusCodes.OK).json(genericResponse);
    } catch (error) {
      console.error("Request reset code failed:", error);
      res.status(StatusCodes.INTERNAL_SERVER_ERROR).json({
        success: false,
        message: "Failed to send reset code",
      });
    }
  }

  // POST Verifies the code the user entered (lets the UI move on to the
  // "new password" screen). Doesn't consume the code - resetPassword checks it again.
  static async verifyCode(req: Request, res: Response): Promise<void> {
    const { email, code } = req.body ?? {};
    try {
      const user = await UserService.findUserWithValidResetCode(email, code);

      if (!user) {
        res
          .status(StatusCodes.BAD_REQUEST)
          .json({ success: false, message: "Invalid or expired code" });
        return;
      }

      res
        .status(StatusCodes.OK)
        .json({ success: true, message: "Code verified" });
    } catch (error) {
      console.error("Verify reset code failed:", error);
      res.status(StatusCodes.INTERNAL_SERVER_ERROR).json({
        success: false,
        message: "Failed to verify code",
      });
    }
  }

  // POST reset the user's password (body: email, code, newPassword)
  static async resetPassword(req: Request, res: Response): Promise<void> {
    const { email, code, newPassword } = req.body ?? {};

    if (
      typeof newPassword !== "string" ||
      newPassword.length < MIN_PASSWORD_LENGTH
    ) {
      res.status(StatusCodes.BAD_REQUEST).json({
        success: false,
        message: `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`,
      });
      return;
    }

    try {
      // Recheck the code one last time
      const user = await UserService.findUserWithValidResetCode(email, code);

      if (!user) {
        res
          .status(StatusCodes.BAD_REQUEST)
          .json({ success: false, message: "Invalid or expired code" });
        return;
      }

      const passwordHash = await bcrypt.hash(newPassword, 12);

      // Save the new password and clear the code so it can't be used again
      await db
        .update(users)
        .set({
          password_hash: passwordHash,
          reset_code_hash: null,
          reset_code_expires: null,
          updated_at_utc: new Date(),
        })
        .where(eq(users.user_id, user.user_id));

      res
        .status(StatusCodes.OK)
        .json({ success: true, message: "Password reset successfully" });
    } catch (error) {
      console.error("Reset password failed:", error);
      res.status(StatusCodes.INTERNAL_SERVER_ERROR).json({
        success: false,
        message: "Failed to reset password",
      });
    }
  }

  // UPDATE user's details
  // TODO
  static async updateUser(req: Request, res: Response): Promise<void> {
    const userId = Number(req.params.userId);
    if (!userId || Number.isNaN(userId)) {
      res
        .status(StatusCodes.BAD_REQUEST)
        .json({ success: false, error: "Invalid or missing user ID" });
      return;
    }

    const {
      username,
      full_name,
      personal_number,
      email,
      phone,
      position_title,
      rank,
      service_type,
      is_active,
    } = req.body as {
      username?: string;
      full_name?: string;
      personal_number?: string;
      email?: string;
      phone?: string;
      position_title?: string;
      rank?: string;
      service_type?: string;
      is_active?: boolean;
    };

    try {
      const [updatedUser] = await db
        .update(users)
        .set({
          username,
          full_name,
          personal_number,
          email,
          phone,
          position_title,
          rank,
          service_type,
          is_active,
          updated_at_utc: new Date(),
        })
        .where(eq(users.user_id, userId))
        .output();

      if (!updatedUser) {
        res
          .status(StatusCodes.BAD_REQUEST)
          .json({ success: false, error: "User not found" });
        return;
      }
      res.json(updatedUser);
    } catch (error) {
      res.status(StatusCodes.INTERNAL_SERVER_ERROR).json({
        success: false,
        message: "Failed to update user",
      });
    }
  }

  // PUT make a user a commander (System Admin only)
  static async createCommander(req: Request, res: Response): Promise<void> {
    const userId = Number(req.params.userId);
    if (!Number.isInteger(userId) || userId <= 0) {
      res
        .status(StatusCodes.BAD_REQUEST)
        .json({ success: false, message: "Invalid or missing user ID" });
      return;
    }

    const adminId = req.user!.user_id;

    try {
      const [targetUser] = await db
        .select({ user_id: users.user_id, is_active: users.is_active })
        .top(1)
        .from(users)
        .where(eq(users.user_id, userId));

      if (!targetUser) {
        res
          .status(StatusCodes.NOT_FOUND)
          .json({ success: false, message: "User not found" });
        return;
      }

      if (!targetUser.is_active) {
        res.status(StatusCodes.BAD_REQUEST).json({
          success: false,
          message: "Cannot make an inactive user a commander",
        });
        return;
      }

      const [currentRole] = await db
        .select({ roleCode: userRoles.roleCode })
        .top(1)
        .from(userRoles)
        .where(eq(userRoles.user_id, userId));

      if (currentRole?.roleCode === "COMMANDER") {
        res.status(StatusCodes.CONFLICT).json({
          success: false,
          message: "User is already a commander",
        });
        return;
      }

      // Don't let this route demote a system admin
      if (currentRole?.roleCode === "SYSTEM_ADMIN") {
        res.status(StatusCodes.BAD_REQUEST).json({
          success: false,
          message: "Cannot change the role of a system admin",
        });
        return;
      }

      if (currentRole) {
        await db
          .update(userRoles)
          .set({
            roleCode: "COMMANDER",
            assignedBy: adminId,
            assignedAtUtc: new Date(),
          })
          .where(eq(userRoles.user_id, userId));
      } else {
        // Shouldn't happen (every user starts as STAFF), but handle it anyway
        await db.insert(userRoles).values({
          user_id: userId,
          roleCode: "COMMANDER",
          assignedBy: adminId,
        });
      }

      res.status(StatusCodes.OK).json({
        success: true,
        message: "User is now a commander",
      });
    } catch (error) {
      console.error("create Commander failed:", error);
      res.status(StatusCodes.INTERNAL_SERVER_ERROR).json({
        success: false,
        message: "Failed to make user a commander",
      });
    }
  }
}
