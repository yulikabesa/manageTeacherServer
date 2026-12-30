import type { Request, Response } from "express";
import { StatusCodes } from "http-status-codes";
import { UserService, type RoleCode } from "../services/userService";
import { EmailService } from "../services/emailService";
import { RoleRequestService } from "../services/roleRequestService";

const TOKEN_COOKIE_NAME = "token";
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
      const userData = req.body ?? {};
      // Default to STAFF if no type was picked
      const userType = userData.user_type ?? "STAFF";

      if (!["STAFF", "TEACHER", "COMMANDER"].includes(userType)) {
        res.status(StatusCodes.BAD_REQUEST).json({
          success: false,
          message: "user_type must be STAFF, TEACHER or COMMANDER",
        });
        return;
      }

      // A teacher must pick an existing active group
      if (userType !== "STAFF") {
        const groupError = await RoleRequestService.checkGroupForRole(
          userType,
          userData.group_id,
        );
        if (groupError) {
          res
            .status(StatusCodes.BAD_REQUEST)
            .json({ success: false, message: groupError });
          return;
        }
      }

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
        user_type: userType,
        group_id: userType === "TEACHER" ? userData.group_id : null,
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

      const user = await UserService.checkCredentials(username, password);

      // Same response for unknown username and wrong password
      if (!user) {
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

      const token = UserService.createToken(user);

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
      // Optional: ?role=TEACHER / COMMANDER / STAFF / SYSTEM_ADMIN
      const role =
        typeof req.query.role === "string"
          ? req.query.role.trim().toUpperCase()
          : undefined;

      if (
        role &&
        !["STAFF", "TEACHER", "COMMANDER", "SYSTEM_ADMIN"].includes(role)
      ) {
        res.status(StatusCodes.BAD_REQUEST).json({
          success: false,
          message: "role must be STAFF, TEACHER, COMMANDER or SYSTEM_ADMIN",
        });
        return;
      }

      // Return empty array or all users (paginated) if no search term is provided
      if (!query) {
        res.status(StatusCodes.OK).json({
          success: true,
          users: [],
          message: "no term was provided",
        });
        return;
      }

      const matchedUsers = await UserService.searchUsers(
        query,
        role as RoleCode | undefined,
      );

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
      const user = await UserService.getUserById(userId);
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
      const user = await UserService.findUserByEmail(email);

      if (!user) {
        res.status(StatusCodes.OK).json(genericResponse);
        return;
      }

      const code = await UserService.createResetCode(user.user_id);

      await EmailService.sendResetCode(user.email, code);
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

      // Save the new password and clear the code so it can't be used again
      await UserService.resetPassword(user.user_id, newPassword);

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

    try {
      const updatedUser = await UserService.updateUser(userId, req.body);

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
      const targetUser = await UserService.getUserActiveStatus(userId);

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

      const currentRole = await UserService.getUserRole(userId);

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
        await UserService.changeRole(userId, "COMMANDER", adminId);
      } else {
        // Shouldn't happen (every user starts as STAFF), but handle it anyway
        await UserService.addRole(userId, "COMMANDER", adminId);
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
