// T103: REST endpoints for fasting sessions (US11) on top of the fasting repository (T092).
import express from "express";
import { requireAuth, asyncHandler } from "../middleware/auth.js";
import { startSession, getActiveSession, endSession, listSessions } from "../repositories/fasting.js";

const router = express.Router();

// Start a session. A second running session is rejected with 409.
router.post(
  "/",
  requireAuth,
  asyncHandler(async (req, res) => {
    return res.status(201).json(await startSession(req.userId, req.body));
  })
);

// History including the running session, newest first.
router.get(
  "/",
  requireAuth,
  asyncHandler(async (req, res) => {
    const limit = req.query.limit === undefined ? undefined : Number(req.query.limit);
    return res.json({ items: await listSessions(req.userId, limit) });
  })
);

router.get(
  "/active",
  requireAuth,
  asyncHandler(async (req, res) => {
    const session = await getActiveSession(req.userId);
    if (!session) {
      return res.status(404).json({ error: "No fasting session is running" });
    }
    return res.json(session);
  })
);

// Stop the running session. Without endedAt it ends now.
router.post(
  "/end",
  requireAuth,
  asyncHandler(async (req, res) => {
    const session = await endSession(req.userId, req.body.endedAt);
    if (!session) {
      return res.status(404).json({ error: "No fasting session is running" });
    }
    return res.json(session);
  })
);

export default router;
