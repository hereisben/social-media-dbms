const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

const pool = require("../db");
const Q = require("../db/queries");
const requireAuth = require("../middleware/authMiddleware");

const router = express.Router();

function createToken(userId) {
  return jwt.sign({ userId }, process.env.JWT_SECRET, {
    algorithm: "HS256",
    expiresIn: "2h",
  });
}

// POST /api/auth/register
router.post("/register", async (req, res) => {
  try {
    const { username, email, password, bio = "" } = req.body || {};

    if (
      typeof username !== "string" ||
      typeof email !== "string" ||
      typeof password !== "string" ||
      typeof bio !== "string"
    ) {
      return res.status(400).json({
        message: "Invalid registration data",
      });
    }

    const cleanUsername = username.trim();
    const cleanEmail = email.trim().toLowerCase();
    const cleanBio = bio.trim();

    if (
      cleanUsername.length < 3 ||
      cleanUsername.length > 30 ||
      !/^[a-zA-Z0-9_]+$/.test(cleanUsername) ||
      cleanEmail.length > 255 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail) ||
      Buffer.byteLength(password, "utf8") > 72 ||
      password.length < 8 ||
      cleanBio.length > 300
    ) {
      return res.status(400).json({
        message: "Invalid username, email, password, or bio",
      });
    }

    const passwordHash = await bcrypt.hash(password, 12);

    const result = await pool.query(Q.users.create, [
      cleanUsername,
      cleanEmail,
      passwordHash,
      cleanBio,
    ]);

    const user = result.rows[0];

    return res.status(201).json({
      message: "Account created successfully",
      user,
      token: createToken(user.user_id),
    });
  } catch (error) {
    if (error.code === "23505") {
      return res.status(409).json({
        message: "Username or email already exists",
      });
    }

    console.error("Registration error:", error);
    return res.status(500).json({
      message: "Registration failed",
    });
  }
});

// POST /api/auth/login
router.post("/login", async (req, res) => {
  try {
    const { identifier, password } = req.body || {};

    if (
      typeof identifier !== "string" ||
      typeof password !== "string" ||
      !identifier.trim() ||
      !password
    ) {
      return res.status(400).json({
        message: "Identifier and password are required",
      });
    }

    const cleanIdentifier = identifier.trim();

    if (
      cleanIdentifier.length > 255 ||
      Buffer.byteLength(password, "utf8") > 72
    ) {
      return res.status(400).json({
        message: "Invalid identifier or password",
      });
    }

    // Emails are case-insensitive; usernames are not.
    const loginIdentifier = cleanIdentifier.includes("@")
      ? cleanIdentifier.toLowerCase()
      : cleanIdentifier;

    const result = await pool.query(Q.users.findForLogin, [loginIdentifier]);

    const user = result.rows[0];

    // Seed accounts cannot authenticate.
    const validPassword =
      user &&
      user.password_hash.startsWith("$2") &&
      (await bcrypt.compare(password, user.password_hash));

    if (!validPassword) {
      return res.status(401).json({
        message: "Invalid credentials",
      });
    }

    return res.json({
      message: "Login successful",
      user: {
        user_id: user.user_id,
        username: user.username,
        email: user.email,
      },
      token: createToken(user.user_id),
    });
  } catch (error) {
    console.error("Login error:", error);

    return res.status(500).json({
      message: "Login failed",
    });
  }
});

// GET /api/auth/me
router.get("/me", requireAuth, async (req, res) => {
  try {
    const result = await pool.query(Q.users.profile, [req.user.userId]);

    if (result.rowCount === 0) {
      return res.status(401).json({
        message: "Account no longer exists",
      });
    }

    return res.json({
      user: result.rows[0],
    });
  } catch (error) {
    console.error("Profile error:", error);
    return res.status(500).json({
      message: "Failed to retrieve account",
    });
  }
});

module.exports = router;
