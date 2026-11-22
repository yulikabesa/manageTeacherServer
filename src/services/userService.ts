// src/services/userService.ts
import bcrypt from "bcryptjs";
import { db } from "../db/db";
import { users } from "../db/schemas/users";
import { userRoles } from "../db/schemas/userRoles";
import { teacherApplications } from "../db/schemas/teacherApplications";
import crypto from "node:crypto";
import { eq } from "drizzle-orm";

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
  wants_teacher: boolean;
};

export class UserService {
  static async createUser(reqBody: CreateUserInput) {
    const { password, wants_teacher, ...userFields } = reqBody;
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

      if (wants_teacher) {
        await tx.insert(teacherApplications).values({ user_id: user.user_id });
      }
      return user.user_id;
    });
  }

  static async getUser(reqBody: CreateUserInput) {}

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
