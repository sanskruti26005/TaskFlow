
import { Router, Response } from "express";
import User from "../models/User.js";
import protect, { AuthRequest } from "../middleware/auth.js";

const router = Router();

// Get the currently logged-in user's profile
router.get("/me", protect, async (req: AuthRequest, res: Response) => {
  try {
    const user = await User.findById(req.userId).select("-password");

    if (!user) {
      res.status(404).json({
        success: false,
        message: "User not found."
      });
      return;
    }

    res.status(200).json({
      success: true,
      user: {
        id: user._id,
        name: user.name,
        email: user.email
      }
    });
  } catch (error) {
    console.error("Get current user error:", error);

    res.status(500).json({
      success: false,
      message: "Unable to fetch user profile."
    });
  }
});

export default router;
