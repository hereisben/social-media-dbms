const express = require("express");

const pool = require("../db");
const Q = require("../db/queries");
const requireAuth = require("../middleware/authMiddleware");

const { parseId, parseLimit } = require("../utils/validation");

const router = express.Router();

// All notification routes require authentication.
router.use(requireAuth);

// GET /api/notifications?limit=20
router.get("/", async (req, res) => {
  try {
    const limit = parseLimit(req.query.limit);

    if (limit === null) {
      return res.status(400).json({
        message: "Invalid limit",
      });
    }

    const result = await pool.query(Q.notifications.list, [
      req.user.userId,
      limit,
    ]);

    return res.json({
      notifications: result.rows,
    });
  } catch (error) {
    console.error("Retrieve notifications error:", error);

    return res.status(500).json({
      message: "Failed to retrieve notifications",
    });
  }
});

// GET /api/notifications/unread-count
router.get("/unread-count", async (req, res) => {
  try {
    const result = await pool.query(Q.notifications.unreadCount, [
      req.user.userId,
    ]);

    return res.json({
      unread: result.rows[0].unread,
    });
  } catch (error) {
    console.error("Retrieve unread count error:", error);

    return res.status(500).json({
      message: "Failed to retrieve unread count",
    });
  }
});

// PATCH /api/notifications/read-all
router.patch("/read-all", async (req, res) => {
  try {
    const result = await pool.query(Q.notifications.markAllRead, [
      req.user.userId,
    ]);

    return res.json({
      message: "All notifications marked as read",
      updated_count: result.rowCount,
    });
  } catch (error) {
    console.error("Mark all notifications read error:", error);

    return res.status(500).json({
      message: "Failed to mark all notifications as read",
    });
  }
});

// PATCH /api/notifications/:id/read
router.patch("/:id/read", async (req, res) => {
  try {
    const notificationId = parseId(req.params.id);

    if (notificationId === null) {
      return res.status(400).json({
        message: "Invalid notification ID",
      });
    }

    const result = await pool.query(Q.notifications.markRead, [
      notificationId,
      req.user.userId,
    ]);

    if (result.rowCount === 0) {
      return res.status(404).json({
        message: "Notification not found",
      });
    }

    return res.json({
      message: "Notification marked as read",
      notification_id: result.rows[0].notification_id,
      is_read: true,
    });
  } catch (error) {
    console.error("Mark notification read error:", error);

    return res.status(500).json({
      message: "Failed to mark notification as read",
    });
  }
});

// DELETE /api/notifications/read
// Static route must appear before DELETE /:id.
router.delete("/read", async (req, res) => {
  try {
    const result = await pool.query(Q.notifications.clearRead, [
      req.user.userId,
    ]);

    return res.json({
      message: "Read notifications cleared successfully",
      deleted_count: result.rowCount,
    });
  } catch (error) {
    console.error("Clear read notifications error:", error);

    return res.status(500).json({
      message: "Failed to clear read notifications",
    });
  }
});

// DELETE /api/notifications/:id
router.delete("/:id", async (req, res) => {
  try {
    const notificationId = parseId(req.params.id);

    if (notificationId === null) {
      return res.status(400).json({
        message: "Invalid notification ID",
      });
    }

    const result = await pool.query(Q.notifications.remove, [
      notificationId,
      req.user.userId,
    ]);

    if (result.rowCount === 0) {
      return res.status(404).json({
        message: "Notification not found",
      });
    }

    return res.json({
      message: "Notification deleted successfully",
      notification_id: result.rows[0].notification_id,
    });
  } catch (error) {
    console.error("Delete notification error:", error);

    return res.status(500).json({
      message: "Failed to delete notification",
    });
  }
});

module.exports = router;
