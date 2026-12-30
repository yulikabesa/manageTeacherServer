// src/services/userService.ts
import bcrypt from "bcryptjs";
import { db } from "../db/db";
import { users } from "../db/schemas/users";
import { userRoles } from "../db/schemas/userRoles";
import { roleRequests } from "../db/schemas/roleRequests";
import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import { and, eq, like, or } from "drizzle-orm";

const TOKEN_EXPIRES_IN = "1d";
const GET_LIMIT = 20;
const RESET_CODE_TTL_MS = 10 * 60 * 1000; // 10 minutes

export type RoleCode = "STAFF" | "TEACHER" | "COMMANDER" | "SYSTEM_ADMIN";

type UpdateUserInput = {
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

type CreateUserInput = {
  username: string;
  password: string;
  full_name: string;
  personal_number: string;
  email: string;
  phone: string;
  position_title: string;
  rank: string;
  service_type: string;
  // The type the user picked in registration. Everyone starts as STAFF;
  // TEACHER / COMMANDER also create an role request
  user_type: "STAFF" | "TEACHER" | "COMMANDER";
  // Required when user_type is TEACHER
  group_id: number | null;
};

export class UserService {
  static async createUser(reqBody: CreateUserInput) {
    const { password, user_type, group_id, ...userFields } = reqBody;
    const passwordHash = await bcrypt.hash(password, 12);
    const now = new Date();

    return db.transaction(async (tx) => {
      const [user] = await tx
        .insert(users)
        .output({ user_id: users.user_id })
        .values({
          ...userFields,
          password_hash: passwordHash,
          is_active: true,
          created_at_utc: now,
          updated_at_utc: now,
        });

      // Every user starts as STAFF - סגל
      await tx
        .insert(userRoles)
        .values({ user_id: user.user_id, roleCode: "STAFF" });

      // A teacher's request goes to the commanders of the group they picked
      if (user_type !== "STAFF") {
        await tx.insert(roleRequests).values({
          requester_user_id: user.user_id,
          requested_role: user_type,
          requested_group_id: user_type === "TEACHER" ? group_id : null,
        });
      }
      return user.user_id;
    });
  }

  // Returns the user if the username exists and the password matches, otherwise null.
  // Same result for unknown username and wrong password.
  static async checkCredentials(username: string, password: string) {
    const [user] = await db
      .select()
      .top(1)
      .from(users)
      .where(eq(users.username, username.trim()));

    const passwordMatches = await bcrypt.compare(
      password,
      user?.password_hash ?? "",
    );

    if (!user || !passwordMatches) return null;
    return user;
  }

  static createToken(user: { user_id: number; username: string }) {
    return jwt.sign(
      { userId: user.user_id, username: user.username },
      process.env.JWT_SECRET!,
      { expiresIn: TOKEN_EXPIRES_IN },
    );
  }

  // role is optional - when given, only users with that role are returned
  static async searchUsers(query: string, role?: RoleCode) {
    const searchPattern = `%${query}%`;

    return db
      .select({
        id: users.user_id,
        username: users.username,
        email: users.email,
        role: userRoles.roleCode,
      })
      .from(users)
      .innerJoin(userRoles, eq(userRoles.user_id, users.user_id))
      .where(
        and(
          or(
            like(users.username, searchPattern),
            like(users.email, searchPattern),
          ),
          role ? eq(userRoles.roleCode, role) : undefined,
        ),
      )
      .orderBy(users.username)
      .offset(0)
      .fetch(GET_LIMIT);
      // TODO: decide if there is a need for the limit
  }

  static async getUserById(userId: number) {
    const [user] = await db
      .select()
      .from(users)
      .where(eq(users.user_id, userId));
    return user;
  }

  static async findUserByEmail(email: string) {
    const [user] = await db
      .select({ user_id: users.user_id, email: users.email })
      .top(1)
      .from(users)
      .where(eq(users.email, email.trim()));
    return user;
  }

  // Creates a new 6-digit reset code, saves its hash and returns the code
  static async createResetCode(userId: number) {
    // Random 6-digit code; padStart keeps codes like "004213" at 6 digits
    const code = crypto.randomInt(0, 1_000_000).toString().padStart(6, "0");

    // Store only the hash - a new request overwrites any older code
    await db
      .update(users)
      .set({
        reset_code_hash: UserService.hashResetCode(code),
        reset_code_expires: new Date(Date.now() + RESET_CODE_TTL_MS),
      })
      .where(eq(users.user_id, userId));

    return code;
  }

  // Saves the new password and clears the code so it can't be used again
  static async resetPassword(userId: number, newPassword: string) {
    const passwordHash = await bcrypt.hash(newPassword, 12);

    await db
      .update(users)
      .set({
        password_hash: passwordHash,
        reset_code_hash: null,
        reset_code_expires: null,
        updated_at_utc: new Date(),
      })
      .where(eq(users.user_id, userId));
  }

  static async updateUser(userId: number, fields: UpdateUserInput) {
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
    } = fields;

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
    return updatedUser;
  }

  static async getUserActiveStatus(userId: number) {
    const [targetUser] = await db
      .select({ user_id: users.user_id, is_active: users.is_active })
      .top(1)
      .from(users)
      .where(eq(users.user_id, userId));
    return targetUser;
  }

  static async getUserRole(userId: number) {
    const [currentRole] = await db
      .select({ roleCode: userRoles.roleCode })
      .top(1)
      .from(userRoles)
      .where(eq(userRoles.user_id, userId));
    return currentRole;
  }

  // Replaces the user's existing role
  static async changeRole(userId: number, roleCode: RoleCode, assignedBy: number) {
    await db
      .update(userRoles)
      .set({
        roleCode,
        assignedBy,
        assignedAtUtc: new Date(),
      })
      .where(eq(userRoles.user_id, userId));
  }

  // For a user that has no role row yet
  static async addRole(userId: number, roleCode: RoleCode, assignedBy: number) {
    await db.insert(userRoles).values({
      user_id: userId,
      roleCode,
      assignedBy,
    });
  }

  static hashResetCode = (code: string) =>
    crypto.createHash("sha256").update(code).digest("hex");
  
  static async findUserWithValidResetCode(email: string, code: string) {
    // Finds the user for this email and checks the reset code against the stored hash.
    // Returns the user only if the code matches and hasn't expired, otherwise null.
    if (typeof email !== "string" || typeof code !== "string") return null;
    if (!/^\d{6}$/.test(code.trim())) return null;

    const [user] = await db
      .select()
      .top(1)
      .from(users)
      .where(eq(users.email, email.trim()));

    if (!user?.reset_code_hash || !user.reset_code_expires) return null;
    if (user.reset_code_expires.getTime() < Date.now()) return null;

    // Constant-time compare so the response time doesn't leak how close a guess was
    const incoming = Buffer.from(this.hashResetCode(code.trim()), "hex");
    const stored = Buffer.from(user.reset_code_hash, "hex");
    if (incoming.length !== stored.length) return null;
    if (!crypto.timingSafeEqual(incoming, stored)) return null;

    return user;
  }
}
