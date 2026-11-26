"use strict";

require("dotenv").config();

const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const pool = require("../db");

const BASE_URL = process.env.AUTH_TEST_BASE_URL || "http://localhost:5000";

const TEST_DB = "social_media_test";

const suffix = crypto.randomBytes(6).toString("hex");

const account = {
  username: `post_${suffix}`,
  email: `post_${suffix}@example.com`,
  password: "DemoPass123!",
  bio: "Post API integration test",
};

let passed = 0;
let failed = 0;

let token;
let userId;
let postId;
let baseline;
let environmentVerified = false;

const postContent = `Database testing ${suffix}`;

// Execute an individual test.
async function check(name, callback) {
  try {
    await callback();
    passed++;
    console.log(`PASS ${passed + failed}: ${name}`);
  } catch (error) {
    failed++;
    console.error(`FAIL ${passed + failed}: ${name}`);
    console.error(`  ${error.message}`);
  }
}

// Send an HTTP request.
async function request(method, path, body, authToken) {
  const headers = {};

  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
  }

  if (authToken !== undefined) {
    headers.Authorization = `Bearer ${authToken}`;
  }

  const response = await fetch(`${BASE_URL}${path}`, {
    method,
    headers,
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });

  const text = await response.text();

  let data;

  try {
    data = JSON.parse(text);
  } catch {
    data = { raw: text };
  }

  return {
    status: response.status,
    data,
  };
}

// Record counts for all six tables.
async function getCounts() {
  const result = await pool.query(`
    SELECT
      (SELECT COUNT(*)::int FROM users) AS users,
      (SELECT COUNT(*)::int FROM posts) AS posts,
      (SELECT COUNT(*)::int FROM comments) AS comments,
      (SELECT COUNT(*)::int FROM likes) AS likes,
      (SELECT COUNT(*)::int FROM friendships) AS friendships,
      (SELECT COUNT(*)::int FROM notifications) AS notifications
  `);

  return result.rows[0];
}

// Verify the script and HTTP server use the test database.
async function verifyEnvironment() {
  const result = await pool.query(`
    SELECT current_database() AS db,
           current_user AS db_user
  `);

  console.log("Connected:", result.rows[0]);

  assert.equal(result.rows[0].db, TEST_DB);

  const health = await request("GET", "/api/db-test");

  assert.equal(health.status, 200);
  assert.equal(health.data.dbName, TEST_DB);

  console.log("Server database verified:", health.data.dbName);
}

// Create isolated temporary test data.
async function setup() {
  const response = await request("POST", "/api/auth/register", account);

  assert.equal(response.status, 201);

  userId = response.data.user.user_id;
  token = response.data.token;

  assert.ok(Number.isSafeInteger(userId));
  assert.ok(userId > 0);
  assert.ok(token);

  // Create a post directly in PostgreSQL.
  const post = await pool.query(
    `INSERT INTO posts (user_id, content)
     VALUES ($1, $2)
     RETURNING post_id`,
    [userId, postContent],
  );

  postId = post.rows[0].post_id;

  // Add two likes to the temporary post.
  await pool.query(
    `INSERT INTO likes (user_id, post_id)
     VALUES ($1, $3), ($2, $3)`,
    [userId, 1, postId],
  );

  // Add one comment.
  await pool.query(
    `INSERT INTO comments (post_id, user_id, content)
     VALUES ($1, $2, $3)`,
    [postId, userId, "Temporary post API comment"],
  );

  console.log("Temporary test user created:", userId);
  console.log("Temporary test post created:", postId);
}

// Remove only the temporary test account.
// PostgreSQL cascades deletion of related test records.
async function cleanup() {
  const connection = await pool.query("SELECT current_database() AS db");

  assert.equal(connection.rows[0].db, TEST_DB);

  const result = await pool.query(
    `DELETE FROM users
     WHERE username = $1
     RETURNING user_id`,
    [account.username],
  );

  console.log(`Cleanup: deleted ${result.rowCount} test user(s)`);
}

async function runTests() {
  // ------------------------------------------------
  // 1. AUTHENTICATION
  // ------------------------------------------------

  console.log("\n--- Authentication ---");

  const protectedPaths = [
    "/api/posts",
    "/api/posts/search?q=database",
    "/api/posts/user/1",
    `/api/posts/${postId}`,
  ];

  for (const path of protectedPaths) {
    await check(`${path} without JWT -> 401`, async () => {
      const response = await request("GET", path);

      assert.equal(response.status, 401);
    });
  }

  await check("Feed with invalid JWT -> 401", async () => {
    const response = await request(
      "GET",
      "/api/posts",
      undefined,
      "invalid.token",
    );

    assert.equal(response.status, 401);
  });

  // ------------------------------------------------
  // 2. HOME FEED
  // ------------------------------------------------

  console.log("\n--- Home Feed ---");

  await check("Retrieve feed -> 200", async () => {
    const response = await request("GET", "/api/posts", undefined, token);

    assert.equal(response.status, 200);
    assert.ok(Array.isArray(response.data.posts));
  });

  await check("Feed uses default limit of 20", async () => {
    const response = await request("GET", "/api/posts", undefined, token);

    assert.equal(response.status, 200);
    assert.equal(response.data.posts.length, Math.min(baseline.posts + 1, 20));
  });

  await check("Feed respects custom limit", async () => {
    const response = await request(
      "GET",
      "/api/posts?limit=5",
      undefined,
      token,
    );

    assert.equal(response.status, 200);
    assert.equal(response.data.posts.length, 5);
  });

  await check("Feed pagination has no overlapping posts", async () => {
    const first = await request(
      "GET",
      "/api/posts?limit=5&offset=0",
      undefined,
      token,
    );

    const second = await request(
      "GET",
      "/api/posts?limit=5&offset=5",
      undefined,
      token,
    );

    assert.equal(first.status, 200);
    assert.equal(second.status, 200);

    assert.equal(first.data.posts.length, 5);
    assert.equal(second.data.posts.length, 5);

    const firstIds = first.data.posts.map((post) => post.post_id);

    const secondIds = second.data.posts.map((post) => post.post_id);

    assert.ok(secondIds.every((id) => !firstIds.includes(id)));
  });

  await check("Feed includes posts from all users", async () => {
    const friendships = await pool.query(
      `SELECT COUNT(*)::int AS count
       FROM friendships
       WHERE requester_id = $1 OR receiver_id = $1`,
      [userId],
    );

    assert.equal(friendships.rows[0].count, 0);

    const response = await request(
      "GET",
      "/api/posts?limit=100",
      undefined,
      token,
    );

    assert.equal(response.status, 200);

    assert.equal(response.data.posts.length, Math.min(baseline.posts + 1, 100));

    assert.ok(response.data.posts.some((post) => post.user_id === userId));

    assert.ok(response.data.posts.some((post) => post.user_id !== userId));
  });

  await check("Feed is ordered newest first", async () => {
    const response = await request(
      "GET",
      "/api/posts?limit=100",
      undefined,
      token,
    );

    const expected = await pool.query(`
      SELECT post_id
      FROM posts
      ORDER BY created_at DESC, post_id DESC
      LIMIT 100
    `);

    assert.equal(response.status, 200);

    assert.deepEqual(
      response.data.posts.map((post) => post.post_id),
      expected.rows.map((post) => post.post_id),
    );
  });

  await check("Feed contains correct aggregate counts", async () => {
    const response = await request(
      "GET",
      "/api/posts?limit=100",
      undefined,
      token,
    );

    assert.equal(response.status, 200);

    const post = response.data.posts.find((item) => item.post_id === postId);

    assert.ok(post);
    assert.equal(post.like_count, 2);
    assert.equal(post.comment_count, 1);
  });

  await check("Feed liked_by_me is correct", async () => {
    const response = await request(
      "GET",
      "/api/posts?limit=100",
      undefined,
      token,
    );

    assert.equal(response.status, 200);

    const post = response.data.posts.find((item) => item.post_id === postId);

    assert.ok(post);
    assert.equal(post.liked_by_me, true);
  });

  await check("Offset beyond available posts returns empty array", async () => {
    const response = await request(
      "GET",
      "/api/posts?offset=10000",
      undefined,
      token,
    );

    assert.equal(response.status, 200);
    assert.deepEqual(response.data.posts, []);
  });

  await check("Limit exceeds maximum -> 400", async () => {
    const response = await request(
      "GET",
      "/api/posts?limit=101",
      undefined,
      token,
    );

    assert.equal(response.status, 400);
  });

  await check("Zero limit -> 400", async () => {
    const response = await request(
      "GET",
      "/api/posts?limit=0",
      undefined,
      token,
    );

    assert.equal(response.status, 400);
  });

  await check("Negative offset -> 400", async () => {
    const response = await request(
      "GET",
      "/api/posts?offset=-1",
      undefined,
      token,
    );

    assert.equal(response.status, 400);
  });

  // ------------------------------------------------
  // 3. POST SEARCH
  // ------------------------------------------------

  console.log("\n--- Post Search ---");

  await check("Search by content -> 200", async () => {
    const response = await request(
      "GET",
      `/api/posts/search?q=${suffix}`,
      undefined,
      token,
    );

    assert.equal(response.status, 200);

    assert.ok(response.data.posts.some((post) => post.post_id === postId));
  });

  await check("Case-insensitive post search", async () => {
    const response = await request(
      "GET",
      `/api/posts/search?q=${encodeURIComponent(postContent.toUpperCase())}`,
      undefined,
      token,
    );

    assert.equal(response.status, 200);

    assert.ok(response.data.posts.some((post) => post.post_id === postId));
  });

  await check("Post search respects result limit", async () => {
    const response = await request(
      "GET",
      "/api/posts/search?q=%25&limit=1",
      undefined,
      token,
    );

    assert.equal(response.status, 200);
    assert.equal(response.data.posts.length, 1);
  });

  await check("No matching posts returns empty array", async () => {
    const response = await request(
      "GET",
      `/api/posts/search?q=nonexistent${suffix}`,
      undefined,
      token,
    );

    assert.equal(response.status, 200);
    assert.deepEqual(response.data.posts, []);
  });

  await check("Missing search keyword -> 400", async () => {
    const response = await request(
      "GET",
      "/api/posts/search",
      undefined,
      token,
    );

    assert.equal(response.status, 400);
  });

  await check("Whitespace-only search keyword -> 400", async () => {
    const response = await request(
      "GET",
      "/api/posts/search?q=%20%20%20",
      undefined,
      token,
    );

    assert.equal(response.status, 400);
  });

  await check("Oversized search keyword -> 400", async () => {
    const response = await request(
      "GET",
      `/api/posts/search?q=${"a".repeat(2001)}`,
      undefined,
      token,
    );

    assert.equal(response.status, 400);
  });

  await check("Invalid search limit -> 400", async () => {
    const response = await request(
      "GET",
      "/api/posts/search?q=database&limit=101",
      undefined,
      token,
    );

    assert.equal(response.status, 400);
  });

  await check("SQL injection-like search treated as data", async () => {
    const keyword = "' OR 1=1 --";

    const response = await request(
      "GET",
      `/api/posts/search?q=${encodeURIComponent(keyword)}`,
      undefined,
      token,
    );

    assert.equal(response.status, 200);
    assert.deepEqual(response.data.posts, []);
  });

  // ------------------------------------------------
  // 4. USER'S POSTS
  // ------------------------------------------------

  console.log("\n--- User Posts ---");

  await check("Retrieve own posts -> 200", async () => {
    const response = await request(
      "GET",
      `/api/posts/user/${userId}`,
      undefined,
      token,
    );

    assert.equal(response.status, 200);
    assert.equal(response.data.posts.length, 1);
    assert.equal(response.data.posts[0].post_id, postId);
  });

  await check("Retrieve another user's posts -> 200", async () => {
    const response = await request(
      "GET",
      "/api/posts/user/1",
      undefined,
      token,
    );

    const expected = await pool.query(
      `SELECT post_id
       FROM posts
       WHERE user_id = $1`,
      [1],
    );

    assert.equal(response.status, 200);

    assert.deepEqual(
      response.data.posts.map((post) => post.post_id).sort(),
      expected.rows.map((post) => post.post_id).sort(),
    );
  });

  await check("User posts contain correct aggregate counts", async () => {
    const response = await request(
      "GET",
      `/api/posts/user/${userId}`,
      undefined,
      token,
    );

    assert.equal(response.status, 200);

    const post = response.data.posts[0];

    assert.equal(post.like_count, 2);
    assert.equal(post.comment_count, 1);
  });

  await check("Existing user without posts returns empty array", async () => {
    // Temporarily move our test post to a seed user.
    try {
      await pool.query("UPDATE posts SET user_id = $1 WHERE post_id = $2", [
        1,
        postId,
      ]);

      const response = await request(
        "GET",
        `/api/posts/user/${userId}`,
        undefined,
        token,
      );

      assert.equal(response.status, 200);
      assert.deepEqual(response.data.posts, []);
    } finally {
      // Restore ownership even if the assertion fails.
      await pool.query("UPDATE posts SET user_id = $1 WHERE post_id = $2", [
        userId,
        postId,
      ]);
    }
  });

  await check("Nonexistent user -> 404", async () => {
    const response = await request(
      "GET",
      "/api/posts/user/2147483647",
      undefined,
      token,
    );

    assert.equal(response.status, 404);
  });

  await check("Invalid user ID -> 400", async () => {
    const response = await request(
      "GET",
      "/api/posts/user/abc",
      undefined,
      token,
    );

    assert.equal(response.status, 400);
  });

  await check("User ID overflow -> 400", async () => {
    const response = await request(
      "GET",
      "/api/posts/user/2147483648",
      undefined,
      token,
    );

    assert.equal(response.status, 400);
  });

  // ------------------------------------------------
  // 5. POST DETAILS
  // ------------------------------------------------

  console.log("\n--- Post Details ---");

  await check("Retrieve post details -> 200", async () => {
    const response = await request(
      "GET",
      `/api/posts/${postId}`,
      undefined,
      token,
    );

    assert.equal(response.status, 200);
    assert.equal(response.data.post.post_id, postId);
    assert.equal(response.data.post.content, postContent);
    assert.equal(response.data.post.user_id, userId);
  });

  await check("Post details contain correct aggregate counts", async () => {
    const response = await request(
      "GET",
      `/api/posts/${postId}`,
      undefined,
      token,
    );

    assert.equal(response.status, 200);
    assert.equal(response.data.post.like_count, 2);
    assert.equal(response.data.post.comment_count, 1);
  });

  await check("Post details liked_by_me reflects current user", async () => {
    const liked = await request(
      "GET",
      `/api/posts/${postId}`,
      undefined,
      token,
    );

    assert.equal(liked.status, 200);
    assert.equal(liked.data.post.liked_by_me, true);

    try {
      await pool.query(
        `DELETE FROM likes
         WHERE user_id = $1 AND post_id = $2`,
        [userId, postId],
      );

      const unliked = await request(
        "GET",
        `/api/posts/${postId}`,
        undefined,
        token,
      );

      assert.equal(unliked.status, 200);
      assert.equal(unliked.data.post.liked_by_me, false);
      assert.equal(unliked.data.post.like_count, 1);
    } finally {
      await pool.query(
        `INSERT INTO likes (user_id, post_id)
         VALUES ($1, $2)
         ON CONFLICT DO NOTHING`,
        [userId, postId],
      );
    }
  });

  await check("Nonexistent post -> 404", async () => {
    const response = await request(
      "GET",
      "/api/posts/2147483647",
      undefined,
      token,
    );

    assert.equal(response.status, 404);
  });

  await check("Invalid post ID -> 400", async () => {
    const response = await request("GET", "/api/posts/abc", undefined, token);

    assert.equal(response.status, 400);
  });

  await check("Zero post ID -> 400", async () => {
    const response = await request("GET", "/api/posts/0", undefined, token);

    assert.equal(response.status, 400);
  });

  await check("Post ID overflow -> 400", async () => {
    const response = await request(
      "GET",
      "/api/posts/2147483648",
      undefined,
      token,
    );

    assert.equal(response.status, 400);
  });

  // ------------------------------------------------
  // 6. CREATE POST
  // ------------------------------------------------

  console.log("\n--- Create Post ---");

  let createdPostId;

  const createdContent = `Created via REST API ${suffix}`;
  const updatedContent = `Updated via REST API ${suffix}`;

  await check("Create post without JWT -> 401", async () => {
    const response = await request("POST", "/api/posts", {
      content: createdContent,
    });

    assert.equal(response.status, 401);
  });

  await check("Create post without content -> 400", async () => {
    const response = await request("POST", "/api/posts", {}, token);

    assert.equal(response.status, 400);
  });

  await check("Empty post content -> 400", async () => {
    const response = await request(
      "POST",
      "/api/posts",
      { content: "" },
      token,
    );

    assert.equal(response.status, 400);
  });

  await check("Whitespace-only post content -> 400", async () => {
    const response = await request(
      "POST",
      "/api/posts",
      { content: "   " },
      token,
    );

    assert.equal(response.status, 400);
  });

  await check("Invalid post content datatype -> 400", async () => {
    const response = await request(
      "POST",
      "/api/posts",
      { content: 123 },
      token,
    );

    assert.equal(response.status, 400);
  });

  await check("Oversized post content -> 400", async () => {
    const response = await request(
      "POST",
      "/api/posts",
      { content: "a".repeat(2001) },
      token,
    );

    assert.equal(response.status, 400);
  });

  await check("Create valid post -> 201", async () => {
    const response = await request(
      "POST",
      "/api/posts",
      { content: createdContent },
      token,
    );

    assert.equal(response.status, 201);

    createdPostId = response.data.post.post_id;

    assert.ok(Number.isSafeInteger(createdPostId));
    assert.ok(createdPostId > 0);
    assert.equal(response.data.post.content, createdContent);
    assert.equal(response.data.message, "Post created successfully");
  });

  await check("Created post persisted in database", async () => {
    const result = await pool.query(
      `SELECT user_id, content
     FROM posts
     WHERE post_id = $1`,
      [createdPostId],
    );

    assert.equal(result.rowCount, 1);
    assert.equal(result.rows[0].user_id, userId);
    assert.equal(result.rows[0].content, createdContent);
  });

  await check("Create post trims surrounding whitespace", async () => {
    const response = await request(
      "POST",
      "/api/posts",
      { content: "  Trimmed post content  " },
      token,
    );

    assert.equal(response.status, 201);
    assert.equal(response.data.post.content, "Trimmed post content");
  });

  await check("Client cannot spoof post author", async () => {
    const response = await request(
      "POST",
      "/api/posts",
      {
        userId: 1,
        user_id: 1,
        content: "Author ownership test",
      },
      token,
    );

    assert.equal(response.status, 201);

    const result = await pool.query(
      "SELECT user_id FROM posts WHERE post_id = $1",
      [response.data.post.post_id],
    );

    assert.equal(result.rowCount, 1);
    assert.equal(result.rows[0].user_id, userId);
  });

  // ------------------------------------------------
  // 7. UPDATE POST
  // ------------------------------------------------

  console.log("\n--- Update Post ---");

  await check("Update post without JWT -> 401", async () => {
    const response = await request("PATCH", `/api/posts/${createdPostId}`, {
      content: updatedContent,
    });

    assert.equal(response.status, 401);
  });

  await check("Update with invalid post ID -> 400", async () => {
    const response = await request(
      "PATCH",
      "/api/posts/abc",
      { content: updatedContent },
      token,
    );

    assert.equal(response.status, 400);
  });

  await check("Update nonexistent post -> 404", async () => {
    const response = await request(
      "PATCH",
      "/api/posts/2147483647",
      { content: updatedContent },
      token,
    );

    assert.equal(response.status, 404);
  });

  await check("Update without content -> 400", async () => {
    const response = await request(
      "PATCH",
      `/api/posts/${createdPostId}`,
      {},
      token,
    );

    assert.equal(response.status, 400);
  });

  await check("Update with whitespace-only content -> 400", async () => {
    const response = await request(
      "PATCH",
      `/api/posts/${createdPostId}`,
      { content: "   " },
      token,
    );

    assert.equal(response.status, 400);
  });

  await check("Update with oversized content -> 400", async () => {
    const response = await request(
      "PATCH",
      `/api/posts/${createdPostId}`,
      { content: "a".repeat(2001) },
      token,
    );

    assert.equal(response.status, 400);
  });

  await check("Owner updates own post -> 200", async () => {
    const response = await request(
      "PATCH",
      `/api/posts/${createdPostId}`,
      { content: updatedContent },
      token,
    );

    assert.equal(response.status, 200);
    assert.equal(response.data.post.post_id, createdPostId);
    assert.equal(response.data.post.content, updatedContent);
  });

  await check("Updated content persisted in database", async () => {
    const result = await pool.query(
      `SELECT user_id, content
     FROM posts
     WHERE post_id = $1`,
      [createdPostId],
    );

    assert.equal(result.rowCount, 1);
    assert.equal(result.rows[0].user_id, userId);
    assert.equal(result.rows[0].content, updatedContent);
  });

  await check("Non-owner cannot update another user's post", async () => {
    const existing = await pool.query(
      `SELECT post_id, content
     FROM posts
     WHERE user_id = $1
     ORDER BY post_id
     LIMIT 1`,
      [1],
    );

    assert.equal(existing.rowCount, 1);

    const target = existing.rows[0];

    const response = await request(
      "PATCH",
      `/api/posts/${target.post_id}`,
      { content: "Unauthorized modification" },
      token,
    );

    assert.equal(response.status, 404);

    const after = await pool.query(
      "SELECT content FROM posts WHERE post_id = $1",
      [target.post_id],
    );

    assert.equal(after.rowCount, 1);
    assert.equal(after.rows[0].content, target.content);
  });

  await check("Client cannot spoof post ownership during update", async () => {
    const existing = await pool.query(
      `SELECT post_id, content
     FROM posts
     WHERE user_id = $1
     ORDER BY post_id
     LIMIT 1`,
      [1],
    );

    assert.equal(existing.rowCount, 1);

    const target = existing.rows[0];

    const response = await request(
      "PATCH",
      `/api/posts/${target.post_id}`,
      {
        user_id: 1,
        userId: 1,
        content: "Spoofed owner modification",
      },
      token,
    );

    assert.equal(response.status, 404);

    const after = await pool.query(
      "SELECT content FROM posts WHERE post_id = $1",
      [target.post_id],
    );

    assert.equal(after.rowCount, 1);
    assert.equal(after.rows[0].content, target.content);
  });

  // ------------------------------------------------
  // 8. DELETE POST
  // ------------------------------------------------

  console.log("\n--- Delete Post ---");

  await check("Delete post without JWT -> 401", async () => {
    const response = await request("DELETE", `/api/posts/${createdPostId}`);

    assert.equal(response.status, 401);
  });

  await check("Delete with invalid post ID -> 400", async () => {
    const response = await request(
      "DELETE",
      "/api/posts/abc",
      undefined,
      token,
    );

    assert.equal(response.status, 400);
  });

  await check("Delete with zero post ID -> 400", async () => {
    const response = await request("DELETE", "/api/posts/0", undefined, token);

    assert.equal(response.status, 400);
  });

  await check("Delete nonexistent post -> 404", async () => {
    const response = await request(
      "DELETE",
      "/api/posts/2147483647",
      undefined,
      token,
    );

    assert.equal(response.status, 404);
  });

  await check("Non-owner cannot delete another user's post", async () => {
    const existing = await pool.query(
      `SELECT post_id
     FROM posts
     WHERE user_id = $1
     ORDER BY post_id
     LIMIT 1`,
      [1],
    );

    assert.equal(existing.rowCount, 1);

    const targetId = existing.rows[0].post_id;

    const response = await request(
      "DELETE",
      `/api/posts/${targetId}`,
      undefined,
      token,
    );

    assert.equal(response.status, 404);

    const after = await pool.query(
      "SELECT post_id FROM posts WHERE post_id = $1",
      [targetId],
    );

    assert.equal(after.rowCount, 1);
  });

  await check("Owner deletes own post -> 200", async () => {
    const response = await request(
      "DELETE",
      `/api/posts/${createdPostId}`,
      undefined,
      token,
    );

    assert.equal(response.status, 200);
    assert.equal(response.data.message, "Post deleted successfully");
  });

  await check("Deleted post no longer exists in database", async () => {
    const result = await pool.query(
      "SELECT post_id FROM posts WHERE post_id = $1",
      [createdPostId],
    );

    assert.equal(result.rowCount, 0);
  });

  await check("Deleted post details -> 404", async () => {
    const response = await request(
      "GET",
      `/api/posts/${createdPostId}`,
      undefined,
      token,
    );

    assert.equal(response.status, 404);
  });

  await check("Deleting an already deleted post -> 404", async () => {
    const response = await request(
      "DELETE",
      `/api/posts/${createdPostId}`,
      undefined,
      token,
    );

    assert.equal(response.status, 404);
  });

  await check("Delete post cascades comments and likes", async () => {
    // Add a comment from another user to the temporary post.
    await pool.query(
      `INSERT INTO comments (post_id, user_id, content)
     VALUES ($1, $2, $3)`,
      [postId, 1, "Cross-user cascade test comment"],
    );

    const before = await pool.query(
      `SELECT
       (SELECT COUNT(*)::int FROM comments
        WHERE post_id = $1) AS comments,
       (SELECT COUNT(*)::int FROM likes
        WHERE post_id = $1) AS likes`,
      [postId],
    );

    assert.deepEqual(before.rows[0], {
      comments: 2,
      likes: 2,
    });

    const response = await request(
      "DELETE",
      `/api/posts/${postId}`,
      undefined,
      token,
    );

    assert.equal(response.status, 200);

    const after = await pool.query(
      `SELECT
       (SELECT COUNT(*)::int FROM posts
        WHERE post_id = $1) AS posts,
       (SELECT COUNT(*)::int FROM comments
        WHERE post_id = $1) AS comments,
       (SELECT COUNT(*)::int FROM likes
        WHERE post_id = $1) AS likes`,
      [postId],
    );

    assert.deepEqual(after.rows[0], {
      posts: 0,
      comments: 0,
      likes: 0,
    });

    const existingUser = await pool.query(
      "SELECT user_id FROM users WHERE user_id = $1",
      [1],
    );

    assert.equal(existingUser.rowCount, 1);
  });
}

async function main() {
  let executionError = null;
  let cleanupError = null;
  let countsRestored = false;

  try {
    console.log("\n=== POST API INTEGRATION TESTS ===\n");

    await verifyEnvironment();
    environmentVerified = true;

    baseline = await getCounts();

    console.log("Before tests:", baseline);

    await setup();
    await runTests();
  } catch (error) {
    executionError = error;
    console.error("TEST RUN ERROR:", error.message);
  } finally {
    try {
      if (environmentVerified && baseline) {
        await cleanup();

        const after = await getCounts();

        console.log("\nBefore:", baseline);
        console.log("After: ", after);

        assert.deepEqual(after, baseline, "Database record counts changed");

        countsRestored = true;

        console.log("PASS: Original record counts preserved");
      }
    } catch (error) {
      cleanupError = error;
      console.error("CLEANUP ERROR:", error.message);
    } finally {
      await pool.end();
    }
  }

  console.log("\n========== TEST SUMMARY ==========");
  console.log(`Passed: ${passed}`);
  console.log(`Failed: ${failed}`);
  console.log(
    `Database integrity: ${countsRestored ? "PASSED" : "NOT VERIFIED"}`,
  );
  console.log("==================================");

  if (executionError || cleanupError || failed > 0) {
    process.exitCode = 1;
  } else {
    console.log("\nALL POST API TESTS PASSED");
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
