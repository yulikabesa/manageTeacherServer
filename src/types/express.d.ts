import type { users } from "../db/schemas/users";

// The logged-in user, as attached by the auth middleware (no secrets)
export type AuthUser = Omit<
  typeof users.$inferSelect,
  "password_hash" | "reset_code_hash" | "reset_code_expires"
>;

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
      token?: string;
    }
  }
}
