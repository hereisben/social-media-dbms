const express = require("express");

const pool = require("../db");
const Q = require("../db/queries");
const requireAuth = require("../middleware/authMiddleware");

const { parseId, parseLimit } = require("../utils/validation");

const router = express.Router();

// All friendship routes require authentication.
router.use(requireAuth);

// GET /api/friendships
router.get("/", async (req, res) => {
  try {
    const result = await pool.query(Q.friendships.friends, [req.user.userId]);

    return res.json({
      friends: result.rows,
    });
  } catch (error) {
    console.error("Retrieve friends error:", error);

    return res.status(500).json({
      message: "Failed to retrieve friends",
    });
  }
});

// GET /api/friendships/incoming
router.get("/incoming", async (req, res) => {
  try {
    const result = await pool.query(Q.friendships.incoming, [req.user.userId]);

    return res.json({
      requests: result.rows,
    });
  } catch (error) {
    console.error("Retrieve incoming requests error:", error);

    return res.status(500).json({
      message: "Failed to retrieve incoming requests",
    });
  }
});

// GET /api/friendships/outgoing
router.get("/outgoing", async (req, res) => {
  try {
    const result = await pool.query(Q.friendships.outgoing, [req.user.userId]);

    return res.json({
      requests: result.rows,
    });
  } catch (error) {
    console.error("Retrieve outgoing requests error:", error);

    return res.status(500).json({
      message: "Failed to retrieve outgoing requests",
    });
  }
});

// GET /api/friendships/suggestions?limit=20
router.get("/suggestions", async (req, res) => {
  try {
    const limit = parseLimit(req.query.limit);

    if (limit === null) {
      return res.status(400).json({
        message: "Invalid limit",
      });
    }

    const result = await pool.query(Q.friendships.suggestions, [
      req.user.userId,
      limit,
    ]);

    return res.json({
      suggestions: result.rows,
    });
  } catch (error) {
    console.error("Retrieve friend suggestions error:", error);

    return res.status(500).json({
      message: "Failed to retrieve friend suggestions",
    });
  }
});

// GET /api/friendships/status/:userId
router.get("/status/:userId", async (req, res) => {
  try {
    const otherUserId = parseId(req.params.userId);
    const currentUserId = req.user.userId;

    if (otherUserId === null) {
      return res.status(400).json({
        message: "Invalid user ID",
      });
    }

    if (otherUserId === currentUserId) {
      return res.status(400).json({
        message: "Cannot check friendship with yourself",
      });
    }

    const user = await pool.query(Q.users.profile, [otherUserId]);

    if (user.rowCount === 0) {
      return res.status(404).json({
        message: "User not found",
      });
    }

    const result = await pool.query(Q.friendships.statusWith, [
      currentUserId,
      otherUserId,
    ]);

    if (result.rowCount === 0) {
      return res.json({
        relationship: null,
      });
    }

    const relationship = result.rows[0];

    return res.json({
      relationship: {
        ...relationship,
        direction:
          relationship.requester_id === currentUserId ? "outgoing" : "incoming",
      },
    });
  } catch (error) {
    console.error("Retrieve friendship status error:", error);

    return res.status(500).json({
      message: "Failed to retrieve friendship status",
    });
  }
});

// POST /api/friendships/:userId
router.post("/:userId", async (req, res) => {
  try {
    const otherUserId = parseId(req.params.userId);
    const currentUserId = req.user.userId;

    if (otherUserId === null) {
      return res.status(400).json({
        message: "Invalid user ID",
      });
    }

    if (otherUserId === currentUserId) {
      return res.status(400).json({
        message: "Cannot send a friend request to yourself",
      });
    }

    const result = await pool.query(Q.friendships.sendRequest, [
      currentUserId,
      otherUserId,
    ]);

    return res.status(201).json({
      message: "Friend request sent successfully",
      relationship: result.rows[0],
    });
  } catch (error) {
    if (error.code === "23505") {
      return res.status(409).json({
        message: "Friendship already exists",
      });
    }

    if (error.code === "23503") {
      return res.status(404).json({
        message: "User not found",
      });
    }

    console.error("Send friend request error:", error);

    return res.status(500).json({
      message: "Failed to send friend request",
    });
  }
});

// PATCH /api/friendships/:userId/accept
router.patch("/:userId/accept", async (req, res) => {
  try {
    const otherUserId = parseId(req.params.userId);
    const currentUserId = req.user.userId;

    if (otherUserId === null) {
      return res.status(400).json({
        message: "Invalid user ID",
      });
    }

    if (otherUserId === currentUserId) {
      return res.status(400).json({
        message: "Cannot accept a friend request from yourself",
      });
    }

    const result = await pool.query(Q.friendships.accept, [
      otherUserId,
      currentUserId,
    ]);

    if (result.rowCount === 0) {
      return res.status(404).json({
        message: "Pending incoming friend request not found",
      });
    }

    return res.json({
      message: "Friend request accepted successfully",
      relationship: result.rows[0],
    });
  } catch (error) {
    console.error("Accept friend request error:", error);

    return res.status(500).json({
      message: "Failed to accept friend request",
    });
  }
});

// PATCH /api/friendships/:userId/decline
router.patch("/:userId/decline", async (req, res) => {
  try {
    const otherUserId = parseId(req.params.userId);
    const currentUserId = req.user.userId;

    if (otherUserId === null) {
      return res.status(400).json({
        message: "Invalid user ID",
      });
    }

    if (otherUserId === currentUserId) {
      return res.status(400).json({
        message: "Cannot decline a friend request from yourself",
      });
    }

    const result = await pool.query(Q.friendships.decline, [
      otherUserId,
      currentUserId,
    ]);

    if (result.rowCount === 0) {
      return res.status(404).json({
        message: "Pending incoming friend request not found",
      });
    }

    return res.json({
      message: "Friend request declined successfully",
      relationship: result.rows[0],
    });
  } catch (error) {
    console.error("Decline friend request error:", error);

    return res.status(500).json({
      message: "Failed to decline friend request",
    });
  }
});

// DELETE /api/friendships/:userId
router.delete("/:userId", async (req, res) => {
  try {
    const otherUserId = parseId(req.params.userId);
    const currentUserId = req.user.userId;

    if (otherUserId === null) {
      return res.status(400).json({
        message: "Invalid user ID",
      });
    }

    if (otherUserId === currentUserId) {
      return res.status(400).json({
        message: "Cannot remove a friendship with yourself",
      });
    }

    const result = await pool.query(Q.friendships.remove, [
      currentUserId,
      otherUserId,
    ]);

    if (result.rowCount === 0) {
      return res.status(404).json({
        message: "Friendship not found",
      });
    }

    return res.json({
      message: "Friendship removed successfully",
      relationship: null,
    });
  } catch (error) {
    console.error("Remove friendship error:", error);

    return res.status(500).json({
      message: "Failed to remove friendship",
    });
  }
});

module.exports = router;
