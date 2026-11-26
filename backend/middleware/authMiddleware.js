const jwt = require("jsonwebtoken");
const pool = require("../db");

async function requireAuth(req, res, next) {
  const authorization = req.headers.authorization;

  if (!authorization?.startsWith("Bearer ")) {
    return res.status(401).json({
      message: "Authentication required",
    });
  }

  const token = authorization.slice(7);

  let payload;

  // 1. Verify JWT signature and expiration.
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET, {
      algorithms: ["HS256"],
    });
  } catch (error) {
    return res.status(401).json({
      message: "Invalid or expired token",
    });
  }

  // 2. Validate the user ID.
  if (
    !payload ||
    typeof payload.userId !== "number" ||
    !Number.isSafeInteger(payload.userId) ||
    payload.userId <= 0 ||
    payload.userId > 2147483647
  ) {
    return res.status(401).json({
      message: "Invalid token",
    });
  }

  // 3. Verify that the account still exists.
  try {
    const result = await pool.query(
      "SELECT user_id FROM users WHERE user_id = $1",
      [payload.userId],
    );

    if (result.rowCount === 0) {
      return res.status(401).json({
        message: "Account no longer exists",
      });
    }
  } catch (error) {
    console.error("Authentication database error:", error);

    return res.status(500).json({
      message: "Authentication failed",
    });
  }

  // 4. Attach the authenticated user's identity.
  req.user = { userId: payload.userId };

  next();
}

module.exports = requireAuth;
