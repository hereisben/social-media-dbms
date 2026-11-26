const express = require("express");

const pool = require("../db");
const Q = require("../db/queries");
const requireAuth = require("../middleware/authMiddleware");

const {
  parseId,
  parseLimit,
  parseOffset,
  parseText,
} = require("../utils/validation");

const router = express.Router();

// All post routes require authentication.
router.use(requireAuth);

// GET /api/posts?limit=20&offset=0
router.get("/", async (req, res) => {
  try {
    const limit = parseLimit(req.query.limit);
    const offset = parseOffset(req.query.offset);

    if (limit === null || offset === null) {
      return res.status(400).json({
        message: "Invalid pagination parameters",
      });
    }

    const result = await pool.query(Q.posts.feed, [
      req.user.userId,
      limit,
      offset,
    ]);

    return res.json({
      posts: result.rows,
    });
  } catch (error) {
    console.error("Post feed error:", error);

    return res.status(500).json({
      message: "Failed to retrieve post feed",
    });
  }
});

// GET /api/posts/search?q=keyword&limit=20
router.get("/search", async (req, res) => {
  try {
    const keyword = parseText(req.query.q, 2000);
    const limit = parseLimit(req.query.limit);

    if (keyword === null || limit === null) {
      return res.status(400).json({
        message: "Invalid search parameters",
      });
    }

    const result = await pool.query(Q.posts.search, [keyword, limit]);

    return res.json({
      posts: result.rows,
    });
  } catch (error) {
    console.error("Post search error:", error);

    return res.status(500).json({
      message: "Failed to search posts",
    });
  }
});

// GET /api/posts/user/:userId
router.get("/user/:userId", async (req, res) => {
  try {
    const userId = parseId(req.params.userId);

    if (userId === null) {
      return res.status(400).json({
        message: "Invalid user ID",
      });
    }

    const user = await pool.query(Q.users.profile, [userId]);

    if (user.rowCount === 0) {
      return res.status(404).json({
        message: "User not found",
      });
    }

    const result = await pool.query(Q.posts.byUser, [userId]);

    return res.json({
      posts: result.rows,
    });
  } catch (error) {
    console.error("User posts error:", error);

    return res.status(500).json({
      message: "Failed to retrieve user posts",
    });
  }
});

// GET /api/posts/:id
router.get("/:id", async (req, res) => {
  try {
    const postId = parseId(req.params.id);

    if (postId === null) {
      return res.status(400).json({
        message: "Invalid post ID",
      });
    }

    const result = await pool.query(Q.posts.details, [postId, req.user.userId]);

    if (result.rowCount === 0) {
      return res.status(404).json({
        message: "Post not found",
      });
    }

    return res.json({
      post: result.rows[0],
    });
  } catch (error) {
    console.error("Post details error:", error);

    return res.status(500).json({
      message: "Failed to retrieve post details",
    });
  }
});

// POST /api/posts
router.post("/", async (req, res) => {
  try {
    const content = parseText(req.body?.content, 2000);

    if (content === null) {
      return res.status(400).json({
        message: "Invalid post content",
      });
    }

    const result = await pool.query(Q.posts.create, [req.user.userId, content]);

    return res.status(201).json({
      message: "Post created successfully",
      post: result.rows[0],
    });
  } catch (error) {
    console.error("Create post error:", error);

    return res.status(500).json({
      message: "Failed to create post",
    });
  }
});

// PATCH /api/posts/:id
router.patch("/:id", async (req, res) => {
  try {
    const postId = parseId(req.params.id);
    const content = parseText(req.body?.content, 2000);

    if (postId === null) {
      return res.status(400).json({
        message: "Invalid post ID",
      });
    }

    if (content === null) {
      return res.status(400).json({
        message: "Invalid post content",
      });
    }

    const result = await pool.query(Q.posts.update, [
      postId,
      req.user.userId,
      content,
    ]);

    if (result.rowCount === 0) {
      return res.status(404).json({
        message: "Post not found or access denied",
      });
    }

    return res.json({
      message: "Post updated successfully",
      post: result.rows[0],
    });
  } catch (error) {
    console.error("Update post error:", error);

    return res.status(500).json({
      message: "Failed to update post",
    });
  }
});

// DELETE /api/posts/:id
router.delete("/:id", async (req, res) => {
  try {
    const postId = parseId(req.params.id);

    if (postId === null) {
      return res.status(400).json({
        message: "Invalid post ID",
      });
    }

    const result = await pool.query(Q.posts.remove, [postId, req.user.userId]);

    if (result.rowCount === 0) {
      return res.status(404).json({
        message: "Post not found or access denied",
      });
    }

    return res.json({
      message: "Post deleted successfully",
    });
  } catch (error) {
    console.error("Delete post error:", error);

    return res.status(500).json({
      message: "Failed to delete post",
    });
  }
});

module.exports = router;
