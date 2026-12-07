// T102: REST endpoints for the user profile (US07) on top of the profile repository (T091).
import express from "express";
import { requireAuth, asyncHandler } from "../middleware/auth.js";
import { getProfile, saveProfile } from "../repositories/profiles.js";

const router = express.Router();

// 404 means "not saved yet": the frontend then keeps its local values.
router.get(
  "/",
  requireAuth,
  asyncHandler(async (req, res) => {
    const profile = await getProfile(req.userId);
    if (!profile) {
      return res.status(404).json({ error: "Profile not found" });
    }
    return res.json(profile);
  })
);

// Creates or replaces the profile (one per user).
router.put(
  "/",
  requireAuth,
  asyncHandler(async (req, res) => {
    return res.json(await saveProfile(req.userId, req.body));
  })
);

export default router;
