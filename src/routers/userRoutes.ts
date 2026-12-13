import express from "express";
import { auth } from "../middleware/auth.ts";
import { requireRole } from "../middleware/requireRole.ts";
import { UserController } from "../controllers/userController";
const router = express.Router();

// sign up
// POST create new user

router.post("/register", UserController.createUser);

// login
// POST login user creates new token

router.post("/login", UserController.loginUser);

// logout
// POST logout user

router.post("/logout", auth, UserController.logoutUser);

// POST forgot user password
// Sends the 6-digit code via email

router.post("/forgotPassword", UserController.requestResetCode);

// POST verify the code for user forgot password

router.post("/verifyResetCode", UserController.verifyCode);

// POST check the code again and save the new password

router.post("/resetPassword", UserController.resetPassword);

// Get user

router.get("/me", auth, UserController.getUser);

// Get users
// only commander and System Admin can use it
// TODO: commander middleware
// GET /api/users/search?q=yael

router.get("/search", auth, UserController.searchUsers);

// GET user by ID

router.get("/:userId", auth, UserController.getUserById);

// UPDATE user details by id
// עצמי לשדות מוגבלים / מפקד

router.patch("/:userId", auth, UserController.updateUser);

// making user a commander
// PUT
// must be System Admin to use

router.put(
  "/:userId/roles",
  auth,
  requireRole("SYSTEM_ADMIN"),
  UserController.createCommander,
);

export default router;
