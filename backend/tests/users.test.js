"use strict";

require("dotenv").config();

const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const bcrypt = require("bcryptjs");
const pool = require("../db");

const BASE_URL = process.env.AUTH_TEST_BASE_URL || "http://localhost:5000";

const TEST_DB = "social_media_test";

const suffix = crypto.randomBytes(6).toString("hex");

const account = {
  username: `user_${suffix}`,
  email: `user_${suffix}@example.com`,
  password: "DemoPass123!",
  bio: "User API integration test",
};

let passed = 0;
let failed = 0;
let token;
let userId;
let baseline;
let environmentVerified = false;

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

// Record counts for all six database tables.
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

// Verify both database connections before writing data.
async function verifyEnvironment() {
  const connection = await pool.query(`
    SELECT current_database() AS db,
           current_user AS db_user
  `);

  console.log("Connected:", connection.rows[0]);

  assert.equal(
    connection.rows[0].db,
    TEST_DB,
    "Refusing to run outside social_media_test",
  );

  const health = await request("GET", "/api/db-test");

  assert.equal(health.status, 200);
  assert.equal(health.data.dbName, TEST_DB);

  console.log("Server database verified:", health.data.dbName);
}

// Register a temporary account for testing.
async function setup() {
  const response = await request("POST", "/api/auth/register", account);

  assert.equal(response.status, 201);

  userId = response.data.user.user_id;
  token = response.data.token;

  assert.ok(Number.isSafeInteger(userId));
  assert.ok(userId > 0);
  assert.ok(token);

  console.log("Temporary test user created:", userId);
}

// Remove only the temporary account.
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

  await check("Search without JWT -> 401", async () => {
    const response = await request("GET", "/api/users/search?q=CS");

    assert.equal(response.status, 401);
  });

  await check("Profile without JWT -> 401", async () => {
    const response = await request("GET", "/api/users/1");

    assert.equal(response.status, 401);
  });

  await check("Search with invalid JWT -> 401", async () => {
    const response = await request(
      "GET",
      "/api/users/search?q=CS",
      undefined,
      "invalid.token",
    );

    assert.equal(response.status, 401);
  });

  // ------------------------------------------------
  // 2. USER SEARCH
  // ------------------------------------------------

  console.log("\n--- User Search ---");

  await check("Search by username -> 200", async () => {
    const response = await request(
      "GET",
      `/api/users/search?q=${account.username}`,
      undefined,
      token,
    );

    assert.equal(response.status, 200);

    assert.ok(response.data.users.some((user) => user.user_id === userId));
  });

  await check("Search by bio -> 200", async () => {
    const response = await request(
      "GET",
      "/api/users/search?q=User%20API%20integration%20test",
      undefined,
      token,
    );

    assert.equal(response.status, 200);

    assert.ok(response.data.users.some((user) => user.user_id === userId));
  });

  await check("Case-insensitive search", async () => {
    const response = await request(
      "GET",
      `/api/users/search?q=${account.username.toUpperCase()}`,
      undefined,
      token,
    );

    assert.equal(response.status, 200);

    assert.ok(response.data.users.some((user) => user.user_id === userId));
  });

  await check("Search result limit", async () => {
    const response = await request(
      "GET",
      `/api/users/search?q=${account.username}&limit=1`,
      undefined,
      token,
    );

    assert.equal(response.status, 200);
    assert.equal(response.data.users.length, 1);
  });

  await check("Search with no matches -> empty array", async () => {
    const response = await request(
      "GET",
      `/api/users/search?q=nonexistent_${suffix}`,
      undefined,
      token,
    );

    assert.equal(response.status, 200);
    assert.deepEqual(response.data.users, []);
  });

  await check("Missing search keyword -> 400", async () => {
    const response = await request(
      "GET",
      "/api/users/search",
      undefined,
      token,
    );

    assert.equal(response.status, 400);
  });

  await check("Whitespace-only keyword -> 400", async () => {
    const response = await request(
      "GET",
      "/api/users/search?q=%20%20%20",
      undefined,
      token,
    );

    assert.equal(response.status, 400);
  });

  await check("Invalid search limit -> 400", async () => {
    const response = await request(
      "GET",
      "/api/users/search?q=CS&limit=101",
      undefined,
      token,
    );

    assert.equal(response.status, 400);
  });

  await check("Negative search limit -> 400", async () => {
    const response = await request(
      "GET",
      "/api/users/search?q=CS&limit=-1",
      undefined,
      token,
    );

    assert.equal(response.status, 400);
  });

  await check("Oversized search keyword -> 400", async () => {
    const response = await request(
      "GET",
      `/api/users/search?q=${"a".repeat(301)}`,
      undefined,
      token,
    );

    assert.equal(response.status, 400);
  });

  await check("Search does not expose credentials", async () => {
    const response = await request(
      "GET",
      `/api/users/search?q=${account.username}`,
      undefined,
      token,
    );

    assert.equal(response.status, 200);
    assert.ok(response.data.users.length > 0);

    for (const user of response.data.users) {
      assert.equal(user.password, undefined);
      assert.equal(user.password_hash, undefined);
      assert.equal(user.email, undefined);
    }
  });

  // ------------------------------------------------
  // 3. USER PROFILE
  // ------------------------------------------------

  console.log("\n--- User Profile ---");

  await check("Retrieve own profile -> 200", async () => {
    const response = await request(
      "GET",
      `/api/users/${userId}`,
      undefined,
      token,
    );

    assert.equal(response.status, 200);
    assert.equal(response.data.user.user_id, userId);
    assert.equal(response.data.user.username, account.username);
  });

  await check("Retrieve another user's profile -> 200", async () => {
    const response = await request("GET", "/api/users/1", undefined, token);

    assert.equal(response.status, 200);
    assert.equal(response.data.user.user_id, 1);
  });

  await check("Profile contains correct initial counts", async () => {
    const response = await request(
      "GET",
      `/api/users/${userId}`,
      undefined,
      token,
    );

    assert.equal(response.status, 200);
    assert.equal(response.data.user.post_count, 0);
    assert.equal(response.data.user.friend_count, 0);
    assert.equal(response.data.user.likes_received, 0);
  });

  await check("Profile does not expose credentials", async () => {
    const response = await request(
      "GET",
      `/api/users/${userId}`,
      undefined,
      token,
    );

    assert.equal(response.status, 200);
    assert.equal(response.data.user.password, undefined);
    assert.equal(response.data.user.password_hash, undefined);
    assert.equal(response.data.user.email, undefined);
  });

  await check("Nonexistent user -> 404", async () => {
    const response = await request(
      "GET",
      "/api/users/2147483647",
      undefined,
      token,
    );

    assert.equal(response.status, 404);
  });

  await check("Invalid user ID -> 400", async () => {
    const response = await request("GET", "/api/users/abc", undefined, token);

    assert.equal(response.status, 400);
  });

  await check("Negative user ID -> 400", async () => {
    const response = await request("GET", "/api/users/-1", undefined, token);

    assert.equal(response.status, 400);
  });

  await check("Zero user ID -> 400", async () => {
    const response = await request("GET", "/api/users/0", undefined, token);

    assert.equal(response.status, 400);
  });

  await check("User ID overflow -> 400", async () => {
    const response = await request(
      "GET",
      "/api/users/2147483648",
      undefined,
      token,
    );

    assert.equal(response.status, 400);
  });

  // ------------------------------------------------
  // 4. UPDATE PROFILE
  // ------------------------------------------------

  console.log("\n--- Update Profile ---");

  const updatedEmail = `updated_${suffix}@example.com`;
  const updatedBio = "Updated User API biography";
  const newPassword = "NewDemoPass456!";

  await check("Update profile without JWT -> 401", async () => {
    const response = await request("PATCH", "/api/users/me", {
      bio: updatedBio,
    });

    assert.equal(response.status, 401);
  });

  await check("Update email and bio -> 200", async () => {
    const response = await request(
      "PATCH",
      "/api/users/me",
      {
        email: updatedEmail,
        bio: updatedBio,
      },
      token,
    );

    assert.equal(response.status, 200);
    assert.equal(response.data.user.user_id, userId);
    assert.equal(response.data.user.email, updatedEmail);
    assert.equal(response.data.user.bio, updatedBio);
    assert.equal(response.data.user.password_hash, undefined);
  });

  await check("Profile update persisted in database", async () => {
    const result = await pool.query(
      `SELECT email, bio
     FROM users
     WHERE user_id = $1`,
      [userId],
    );

    assert.equal(result.rows[0].email, updatedEmail);
    assert.equal(result.rows[0].bio, updatedBio);
  });

  await check("Update bio only preserves email", async () => {
    const response = await request(
      "PATCH",
      "/api/users/me",
      { bio: "Bio-only update" },
      token,
    );

    assert.equal(response.status, 200);
    assert.equal(response.data.user.bio, "Bio-only update");
    assert.equal(response.data.user.email, updatedEmail);
  });

  await check("Update email only preserves bio", async () => {
    const response = await request(
      "PATCH",
      "/api/users/me",
      { email: account.email },
      token,
    );

    assert.equal(response.status, 200);
    assert.equal(response.data.user.email, account.email);
    assert.equal(response.data.user.bio, "Bio-only update");
  });

  await check("Empty bio is allowed", async () => {
    const response = await request(
      "PATCH",
      "/api/users/me",
      { bio: "" },
      token,
    );

    assert.equal(response.status, 200);
    assert.equal(response.data.user.bio, "");
  });

  await check("Email normalization", async () => {
    const response = await request(
      "PATCH",
      "/api/users/me",
      { email: `  ${updatedEmail.toUpperCase()}  ` },
      token,
    );

    assert.equal(response.status, 200);
    assert.equal(response.data.user.email, updatedEmail);
  });

  await check("Invalid email -> 400", async () => {
    const response = await request(
      "PATCH",
      "/api/users/me",
      { email: "invalid-email" },
      token,
    );

    assert.equal(response.status, 400);
  });

  await check("Oversized bio -> 400", async () => {
    const response = await request(
      "PATCH",
      "/api/users/me",
      { bio: "a".repeat(301) },
      token,
    );

    assert.equal(response.status, 400);
  });

  await check("No profile fields -> 400", async () => {
    const response = await request("PATCH", "/api/users/me", {}, token);

    assert.equal(response.status, 400);
  });

  await check("Duplicate email -> 409", async () => {
    const existing = await pool.query(
      "SELECT email FROM users WHERE user_id = $1",
      [1],
    );

    assert.equal(existing.rowCount, 1);

    const response = await request(
      "PATCH",
      "/api/users/me",
      { email: existing.rows[0].email },
      token,
    );

    assert.equal(response.status, 409);
  });

  await check("Client cannot spoof profile owner", async () => {
    const before = await pool.query(
      "SELECT bio FROM users WHERE user_id = $1",
      [1],
    );

    assert.equal(before.rowCount, 1);

    const response = await request(
      "PATCH",
      "/api/users/me",
      {
        userId: 1,
        user_id: 1,
        bio: "Ownership validation test",
      },
      token,
    );

    assert.equal(response.status, 200);
    assert.equal(response.data.user.user_id, userId);
    assert.equal(response.data.user.bio, "Ownership validation test");

    const after = await pool.query(
      "SELECT bio FROM users WHERE user_id = $1",
      [1],
    );

    assert.deepEqual(after.rows, before.rows);
  });

  // ------------------------------------------------
  // 5. CHANGE PASSWORD
  // ------------------------------------------------

  console.log("\n--- Change Password ---");

  await check("Change password without JWT -> 401", async () => {
    const response = await request("PATCH", "/api/users/me/password", {
      currentPassword: account.password,
      newPassword,
    });

    assert.equal(response.status, 401);
  });

  await check("Missing current password -> 400", async () => {
    const response = await request(
      "PATCH",
      "/api/users/me/password",
      { newPassword },
      token,
    );

    assert.equal(response.status, 400);
  });

  await check("Incorrect current password -> 401", async () => {
    const response = await request(
      "PATCH",
      "/api/users/me/password",
      {
        currentPassword: "WrongPassword123!",
        newPassword,
      },
      token,
    );

    assert.equal(response.status, 401);
  });

  await check("New password too short -> 400", async () => {
    const response = await request(
      "PATCH",
      "/api/users/me/password",
      {
        currentPassword: account.password,
        newPassword: "abc",
      },
      token,
    );

    assert.equal(response.status, 400);
  });

  await check("New password exceeds bcrypt limit -> 400", async () => {
    const response = await request(
      "PATCH",
      "/api/users/me/password",
      {
        currentPassword: account.password,
        newPassword: "a".repeat(73),
      },
      token,
    );

    assert.equal(response.status, 400);
  });

  await check("Same current and new password -> 400", async () => {
    const response = await request(
      "PATCH",
      "/api/users/me/password",
      {
        currentPassword: account.password,
        newPassword: account.password,
      },
      token,
    );

    assert.equal(response.status, 400);
  });

  await check("Change password successfully -> 200", async () => {
    const response = await request(
      "PATCH",
      "/api/users/me/password",
      {
        currentPassword: account.password,
        newPassword,
      },
      token,
    );

    assert.equal(response.status, 200);
    assert.equal(response.data.message, "Password changed successfully");
    assert.equal(response.data.password_hash, undefined);
  });

  await check("New password stored as bcrypt hash", async () => {
    const result = await pool.query(
      "SELECT password_hash FROM users WHERE user_id = $1",
      [userId],
    );

    assert.equal(result.rowCount, 1);

    const hash = result.rows[0].password_hash;

    assert.notEqual(hash, newPassword);
    assert.match(hash, /^\$2[aby]\$/);
    assert.equal(await bcrypt.compare(newPassword, hash), true);
    assert.equal(await bcrypt.compare(account.password, hash), false);
  });

  await check("Old password no longer works -> 401", async () => {
    const response = await request("POST", "/api/auth/login", {
      identifier: account.username,
      password: account.password,
    });

    assert.equal(response.status, 401);
  });

  await check("Login with new password -> 200", async () => {
    const response = await request("POST", "/api/auth/login", {
      identifier: account.username,
      password: newPassword,
    });

    assert.equal(response.status, 200);
    assert.equal(response.data.user.user_id, userId);
    assert.ok(response.data.token);

    token = response.data.token;
  });

  // ------------------------------------------------
  // 6. DELETE ACCOUNT
  // ------------------------------------------------

  console.log("\n--- Delete Account ---");

  await check("Delete account without JWT -> 401", async () => {
    const response = await request("DELETE", "/api/users/me", {
      password: newPassword,
    });

    assert.equal(response.status, 401);
  });

  await check("Delete account without password -> 400", async () => {
    const response = await request("DELETE", "/api/users/me", {}, token);

    assert.equal(response.status, 400);
  });

  await check("Delete with incorrect password -> 401", async () => {
    const response = await request(
      "DELETE",
      "/api/users/me",
      { password: "WrongPassword123!" },
      token,
    );

    assert.equal(response.status, 401);
  });

  await check("Account survives rejected deletion", async () => {
    const response = await request("GET", "/api/auth/me", undefined, token);

    assert.equal(response.status, 200);
    assert.equal(response.data.user.user_id, userId);
  });

  await check("Delete account and cascade dependent records", async () => {
    // Create dependent records belonging to the temporary user.
    const post = await pool.query(
      `INSERT INTO posts (user_id, content)
     VALUES ($1, $2)
     RETURNING post_id`,
      [userId, "Temporary cascade test post"],
    );

    const postId = post.rows[0].post_id;

    await pool.query(
      `INSERT INTO comments (post_id, user_id, content)
     VALUES ($1, $2, $3)`,
      [postId, userId, "Temporary cascade test comment"],
    );

    await pool.query(
      `INSERT INTO likes (user_id, post_id)
     VALUES ($1, $2)`,
      [userId, postId],
    );

    await pool.query(
      `INSERT INTO friendships
       (requester_id, receiver_id, status)
     VALUES ($1, $2, 'pending')`,
      [userId, 1],
    );

    await pool.query(
      `INSERT INTO notifications (user_id, type, message)
     VALUES ($1, 'comment', $2)`,
      [userId, "Temporary cascade test notification"],
    );

    const before = await pool.query(
      `SELECT
       (SELECT COUNT(*)::int FROM posts
        WHERE user_id = $1) AS posts,
       (SELECT COUNT(*)::int FROM comments
        WHERE user_id = $1 OR post_id = $2) AS comments,
       (SELECT COUNT(*)::int FROM likes
        WHERE user_id = $1 OR post_id = $2) AS likes,
       (SELECT COUNT(*)::int FROM friendships
        WHERE requester_id = $1 OR receiver_id = $1) AS friendships,
       (SELECT COUNT(*)::int FROM notifications
        WHERE user_id = $1) AS notifications`,
      [userId, postId],
    );

    assert.deepEqual(before.rows[0], {
      posts: 1,
      comments: 1,
      likes: 1,
      friendships: 1,
      notifications: 1,
    });

    const response = await request(
      "DELETE",
      "/api/users/me",
      { password: newPassword },
      token,
    );

    assert.equal(response.status, 200);
    assert.equal(response.data.message, "Account deleted successfully");

    const after = await pool.query(
      `SELECT
       (SELECT COUNT(*)::int FROM posts
        WHERE user_id = $1) AS posts,
       (SELECT COUNT(*)::int FROM comments
        WHERE user_id = $1 OR post_id = $2) AS comments,
       (SELECT COUNT(*)::int FROM likes
        WHERE user_id = $1 OR post_id = $2) AS likes,
       (SELECT COUNT(*)::int FROM friendships
        WHERE requester_id = $1 OR receiver_id = $1) AS friendships,
       (SELECT COUNT(*)::int FROM notifications
        WHERE user_id = $1) AS notifications`,
      [userId, postId],
    );

    assert.deepEqual(after.rows[0], {
      posts: 0,
      comments: 0,
      likes: 0,
      friendships: 0,
      notifications: 0,
    });
  });

  await check("Deleted user no longer exists in database", async () => {
    const result = await pool.query(
      "SELECT user_id FROM users WHERE user_id = $1",
      [userId],
    );

    assert.equal(result.rowCount, 0);
  });

  await check("Deleted user's JWT rejected -> 401", async () => {
    const response = await request("GET", "/api/users/1", undefined, token);

    assert.equal(response.status, 401);
    assert.equal(response.data.message, "Account no longer exists");
  });

  await check("Deleted user cannot log in -> 401", async () => {
    const response = await request("POST", "/api/auth/login", {
      identifier: account.username,
      password: newPassword,
    });

    assert.equal(response.status, 401);
  });
}

async function main() {
  let executionError = null;
  let cleanupError = null;
  let countsRestored = false;

  try {
    console.log("\n=== USER API INTEGRATION TESTS ===\n");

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
    console.log("\nALL USER API TESTS PASSED");
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
