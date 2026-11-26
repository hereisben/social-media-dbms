const express = require("express");
const bcrypt = require("bcryptjs");

const pool = require("../db");
const Q = require("../db/queries");
const requireAuth = require("../middleware/authMiddleware");

const { parseId, parseLimit, parseText } = require("../utils/validation");

const router = express.Router();

router.use(requireAuth);

// GET /api/users/search?q=keyword&limit=20
router.get("/search", async (req, res) => {
  try {
    const keyword = parseText(req.query.q, 300);
    const limit = parseLimit(req.query.limit);

    if (keyword === null || limit === null) {
      return res.status(400).json({
        message: "Invalid search parameters",
      });
    }

    const result = await pool.query(Q.users.search, [keyword, limit]);

    return res.json({
      users: result.rows,
    });
  } catch (error) {
    console.error("User search error:", error);

    return res.status(500).json({
      message: "Failed to search users",
    });
  }
});

// GET /api/users/:id
router.get("/:id", async (req, res) => {
  try {
    const userId = parseId(req.params.id);

    if (userId === null) {
      return res.status(400).json({
        message: "Invalid user ID",
      });
    }

    const result = await pool.query(Q.users.profile, [userId]);

    if (result.rowCount === 0) {
      return res.status(404).json({
        message: "User not found",
      });
    }

    return res.json({
      user: result.rows[0],
    });
  } catch (error) {
    console.error("User profile error:", error);

    return res.status(500).json({
      message: "Failed to retrieve user profile",
    });
  }
});

// PATCH /api/users/me
router.patch("/me", async (req, res) => {
  try {
    const { email, bio } = req.body || {};

    if (email === undefined && bio === undefined) {
      return res.status(400).json({
        message: "No profile fields provided",
      });
    }

    let cleanEmail = null;
    let cleanBio = null;

    if (email !== undefined) {
      cleanEmail = parseText(email, 255);

      if (
        cleanEmail === null ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)
      ) {
        return res.status(400).json({
          message: "Invalid email",
        });
      }

      cleanEmail = cleanEmail.toLowerCase();
    }

    if (bio !== undefined) {
      cleanBio = parseText(bio, 300, true);

      if (cleanBio === null) {
        return res.status(400).json({
          message: "Invalid bio",
        });
      }
    }

    const result = await pool.query(Q.users.updateProfile, [
      req.user.userId,
      cleanEmail,
      cleanBio,
    ]);

    if (result.rowCount === 0) {
      return res.status(404).json({
        message: "User not found",
      });
    }

    return res.json({
      message: "Profile updated successfully",
      user: result.rows[0],
    });
  } catch (error) {
    if (error.code === "23505") {
      return res.status(409).json({
        message: "Email already exists",
      });
    }

    console.error("Update profile error:", error);

    return res.status(500).json({
      message: "Failed to update profile",
    });
  }
});

// PATCH /api/users/me/password
router.patch("/me/password", async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body || {};

    if (
      typeof currentPassword !== "string" ||
      currentPassword.length === 0 ||
      Buffer.byteLength(currentPassword, "utf8") > 72 ||
      typeof newPassword !== "string" ||
      newPassword.length < 8 ||
      Buffer.byteLength(newPassword, "utf8") > 72
    ) {
      return res.status(400).json({
        message: "Invalid password data",
      });
    }

    const userId = req.user.userId;

    const result = await pool.query(Q.users.findPasswordById, [userId]);

    if (result.rowCount === 0) {
      return res.status(404).json({
        message: "User not found",
      });
    }

    const currentHash = result.rows[0].password_hash;

    const validPassword =
      currentHash.startsWith("$2") &&
      (await bcrypt.compare(currentPassword, currentHash));

    if (!validPassword) {
      return res.status(401).json({
        message: "Incorrect current password",
      });
    }

    if (currentPassword === newPassword) {
      return res.status(400).json({
        message: "New password must be different",
      });
    }

    const newHash = await bcrypt.hash(newPassword, 12);

    const updated = await pool.query(Q.users.changePassword, [
      userId,
      newHash,
      currentHash,
    ]);

    if (updated.rowCount === 0) {
      return res.status(409).json({
        message: "Account changed. Please try again",
      });
    }

    return res.json({
      message: "Password changed successfully",
    });
  } catch (error) {
    console.error("Change password error:", error);

    return res.status(500).json({
      message: "Failed to change password",
    });
  }
});

// DELETE /api/users/me
router.delete("/me", async (req, res) => {
  try {
    const { password } = req.body || {};

    if (
      typeof password !== "string" ||
      password.length === 0 ||
      Buffer.byteLength(password, "utf8") > 72
    ) {
      return res.status(400).json({
        message: "Password is required",
      });
    }

    const userId = req.user.userId;

    const result = await pool.query(Q.users.findPasswordById, [userId]);

    if (result.rowCount === 0) {
      return res.status(404).json({
        message: "User not found",
      });
    }

    const currentHash = result.rows[0].password_hash;

    const validPassword =
      currentHash.startsWith("$2") &&
      (await bcrypt.compare(password, currentHash));

    if (!validPassword) {
      return res.status(401).json({
        message: "Incorrect password",
      });
    }

    const deleted = await pool.query(Q.users.removeVerified, [
      userId,
      currentHash,
    ]);

    if (deleted.rowCount === 0) {
      return res.status(409).json({
        message: "Account changed. Please try again",
      });
    }

    return res.json({
      message: "Account deleted successfully",
    });
  } catch (error) {
    console.error("Delete account error:", error);

    return res.status(500).json({
      message: "Failed to delete account",
    });
  }
});

module.exports = router;
