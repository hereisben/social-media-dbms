"use strict";

require("dotenv").config();

const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const pool = require("../db");

const BASE_URL = process.env.AUTH_TEST_BASE_URL || "http://localhost:5000";

const TEST_DB = "social_media_test";
const suffix = crypto.randomBytes(6).toString("hex");

const accounts = {
  alice: {
    username: `la_${suffix}`,
    email: `la_${suffix}@example.com`,
    password: "DemoPass123!",
  },
  bob: {
    username: `lb_${suffix}`,
    email: `lb_${suffix}@example.com`,
    password: "DemoPass123!",
  },
  charlie: {
    username: `lc_${suffix}`,
    email: `lc_${suffix}@example.com`,
    password: "DemoPass123!",
  },
};

let passed = 0;
let failed = 0;
let baseline;
let environmentVerified = false;

let alice;
let bob;
let charlie;

let postId;
let emptyPostId;

// ------------------------------------------------
// TEST HELPERS
// ------------------------------------------------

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

async function request(method, path, body, token) {
  const headers = {};

  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
  }

  if (token !== undefined) {
    headers.Authorization = `Bearer ${token}`;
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

async function registerAccount(account) {
  const response = await request("POST", "/api/auth/register", account);

  assert.equal(response.status, 201);

  const id = response.data.user.user_id;
  const token = response.data.token;

  assert.ok(Number.isSafeInteger(id));
  assert.ok(id > 0);
  assert.ok(token);

  return {
    id,
    token,
    username: account.username,
  };
}

async function createPost(user, content) {
  const response = await request("POST", "/api/posts", { content }, user.token);

  assert.equal(response.status, 201);

  const id = response.data.post.post_id;

  assert.ok(Number.isSafeInteger(id));
  assert.ok(id > 0);

  return id;
}

async function getLikes(id) {
  const result = await pool.query(
    `SELECT user_id, post_id
     FROM likes
     WHERE post_id = $1
     ORDER BY user_id`,
    [id],
  );

  return result.rows;
}

async function hasLike(userId, id) {
  const result = await pool.query(
    `SELECT user_id
     FROM likes
     WHERE user_id = $1
       AND post_id = $2`,
    [userId, id],
  );

  return result.rowCount === 1;
}

async function getLikeNotifications(userId) {
  const result = await pool.query(
    `SELECT notification_id, user_id, type,
            message, is_read
     FROM notifications
     WHERE user_id = $1
       AND type = 'like'
     ORDER BY notification_id`,
    [userId],
  );

  return result.rows;
}

// ------------------------------------------------
// SETUP AND CLEANUP
// ------------------------------------------------

async function setup() {
  alice = await registerAccount(accounts.alice);
  bob = await registerAccount(accounts.bob);
  charlie = await registerAccount(accounts.charlie);

  console.log("Temporary users:", {
    alice: alice.id,
    bob: bob.id,
    charlie: charlie.id,
  });

  postId = await createPost(alice, `Like API test post ${suffix}`);

  emptyPostId = await createPost(alice, `Empty like test post ${suffix}`);

  // Create two initial likes without notifications.
  // Different timestamps provide deterministic ordering.
  await pool.query(
    `INSERT INTO likes (user_id, post_id, created_at)
     VALUES
       ($1, $3, NOW() - INTERVAL '2 minutes'),
       ($2, $3, NOW() - INTERVAL '1 minute')`,
    [alice.id, charlie.id, postId],
  );

  console.log("Temporary posts:", {
    postId,
    emptyPostId,
  });
}

async function cleanup() {
  const connection = await pool.query("SELECT current_database() AS db");

  assert.equal(connection.rows[0].db, TEST_DB);

  const usernames = Object.values(accounts).map((account) => account.username);

  const result = await pool.query(
    `DELETE FROM users
     WHERE username = ANY($1::text[])
     RETURNING user_id`,
    [usernames],
  );

  console.log(`Cleanup: deleted ${result.rowCount} test user(s)`);
}

// ------------------------------------------------
// INTEGRATION TESTS
// ------------------------------------------------

async function runTests() {
  // ==============================================
  // 1. AUTHENTICATION — 4 TESTS
  // ==============================================

  console.log("\n--- Authentication ---");

  for (const method of ["GET", "POST", "DELETE"]) {
    await check(`${method} likes without JWT -> 401`, async () => {
      const response = await request(method, `/api/likes/${postId}`);

      assert.equal(response.status, 401);
    });
  }

  await check("Invalid JWT -> 401", async () => {
    const response = await request(
      "GET",
      `/api/likes/${postId}`,
      undefined,
      "invalid.token",
    );

    assert.equal(response.status, 401);
  });

  // ==============================================
  // 2. RETRIEVE LIKERS — 7 TESTS
  // ==============================================

  console.log("\n--- Retrieve Likers ---");

  await check("Retrieve likers -> 200", async () => {
    const response = await request(
      "GET",
      `/api/likes/${postId}`,
      undefined,
      bob.token,
    );

    assert.equal(response.status, 200);
    assert.ok(Array.isArray(response.data.likers));
    assert.equal(response.data.likers.length, 2);
  });

  await check("Likers are ordered newest first", async () => {
    const response = await request(
      "GET",
      `/api/likes/${postId}`,
      undefined,
      bob.token,
    );

    assert.equal(response.status, 200);

    assert.deepEqual(
      response.data.likers.map((liker) => liker.user_id),
      [charlie.id, alice.id],
    );
  });

  await check("Likers contain correct public user information", async () => {
    const response = await request(
      "GET",
      `/api/likes/${postId}`,
      undefined,
      bob.token,
    );

    assert.equal(response.status, 200);

    const liker = response.data.likers.find(
      (item) => item.user_id === charlie.id,
    );

    assert.ok(liker);
    assert.equal(liker.username, charlie.username);
    assert.ok(liker.created_at);

    for (const item of response.data.likers) {
      assert.ok(!("email" in item));
      assert.ok(!("password" in item));
      assert.ok(!("password_hash" in item));
    }
  });

  await check("Existing post without likes returns empty array", async () => {
    const response = await request(
      "GET",
      `/api/likes/${emptyPostId}`,
      undefined,
      bob.token,
    );

    assert.equal(response.status, 200);
    assert.deepEqual(response.data.likers, []);
  });

  await check("Retrieve likes of nonexistent post -> 404", async () => {
    const response = await request(
      "GET",
      "/api/likes/2147483647",
      undefined,
      bob.token,
    );

    assert.equal(response.status, 404);
  });

  await check("Retrieve likes with invalid post ID -> 400", async () => {
    const response = await request(
      "GET",
      "/api/likes/abc",
      undefined,
      bob.token,
    );

    assert.equal(response.status, 400);
  });

  await check("Retrieve likes with overflowing post ID -> 400", async () => {
    const response = await request(
      "GET",
      "/api/likes/2147483648",
      undefined,
      bob.token,
    );

    assert.equal(response.status, 400);
  });

  // ==============================================
  // 3. LIKE POST — 9 TESTS
  // ==============================================

  console.log("\n--- Like Post ---");

  const invalidLikeCases = [
    ["Invalid post ID", "abc", 400],
    ["Zero post ID", "0", 400],
    ["Overflowing post ID", "2147483648", 400],
    ["Nonexistent post", "2147483647", 404],
  ];

  for (const [name, id, status] of invalidLikeCases) {
    await check(`${name} -> ${status}`, async () => {
      const before = await getCounts();

      const response = await request(
        "POST",
        `/api/likes/${id}`,
        undefined,
        bob.token,
      );

      assert.equal(response.status, status);
      assert.deepEqual(await getCounts(), before);
    });
  }

  await check("Like another user's post -> 201", async () => {
    const response = await request(
      "POST",
      `/api/likes/${postId}`,
      undefined,
      bob.token,
    );

    assert.equal(response.status, 201);

    assert.deepEqual(response.data, {
      message: "Post liked successfully",
      liked: true,
      changed: true,
    });
  });

  await check("Like persisted in database", async () => {
    assert.equal(await hasLike(bob.id, postId), true);

    const likes = await getLikes(postId);

    assert.equal(likes.length, 3);
  });

  await check("Duplicate like is idempotent -> 200", async () => {
    const before = await getCounts();

    const response = await request(
      "POST",
      `/api/likes/${postId}`,
      undefined,
      bob.token,
    );

    assert.equal(response.status, 200);

    assert.deepEqual(response.data, {
      message: "Post already liked",
      liked: true,
      changed: false,
    });

    assert.deepEqual(await getCounts(), before);
  });

  await check("Composite key prevents duplicate like records", async () => {
    const result = await pool.query(
      `SELECT COUNT(*)::int AS count
       FROM likes
       WHERE user_id = $1
         AND post_id = $2`,
      [bob.id, postId],
    );

    assert.equal(result.rows[0].count, 1);
  });

  await check("Client cannot spoof liker identity", async () => {
    const response = await request(
      "POST",
      `/api/likes/${emptyPostId}`,
      {
        user_id: charlie.id,
        userId: charlie.id,
      },
      bob.token,
    );

    assert.equal(response.status, 201);
    assert.equal(response.data.liked, true);
    assert.equal(response.data.changed, true);

    assert.equal(await hasLike(bob.id, emptyPostId), true);

    assert.equal(await hasLike(charlie.id, emptyPostId), false);
  });

  // ==============================================
  // 4. NOTIFICATIONS — 6 TESTS
  // ==============================================

  console.log("\n--- Like Notifications ---");

  await check("Cross-user likes notify post owner", async () => {
    const notifications = await getLikeNotifications(alice.id);

    // Bob liked two different posts owned by Alice.
    assert.equal(notifications.length, 2);
  });

  await check("Like notification fields are correct", async () => {
    const notifications = await getLikeNotifications(alice.id);

    assert.equal(notifications.length, 2);

    for (const notification of notifications) {
      assert.equal(notification.user_id, alice.id);
      assert.equal(notification.type, "like");

      assert.equal(notification.message, `${bob.username} liked your post`);

      assert.equal(notification.is_read, false);
    }
  });

  await check("Duplicate like creates no extra notification", async () => {
    const before = await getLikeNotifications(alice.id);

    const response = await request(
      "POST",
      `/api/likes/${postId}`,
      undefined,
      bob.token,
    );

    assert.equal(response.status, 200);
    assert.equal(response.data.changed, false);

    assert.deepEqual(await getLikeNotifications(alice.id), before);
  });

  await check("Liker and unrelated user receive no notification", async () => {
    assert.deepEqual(await getLikeNotifications(bob.id), []);

    assert.deepEqual(await getLikeNotifications(charlie.id), []);
  });

  await check("User can like own post -> 201", async () => {
    const response = await request(
      "POST",
      `/api/likes/${emptyPostId}`,
      undefined,
      alice.token,
    );

    assert.equal(response.status, 201);
    assert.equal(response.data.liked, true);
    assert.equal(response.data.changed, true);

    assert.equal(await hasLike(alice.id, emptyPostId), true);
  });

  await check("Liking own post creates no notification", async () => {
    const notifications = await getLikeNotifications(alice.id);

    assert.equal(notifications.length, 2);
  });

  // ==============================================
  // 5. UNLIKE POST — 10 TESTS
  // ==============================================

  console.log("\n--- Unlike Post ---");

  const invalidUnlikeCases = [
    ["Invalid unlike post ID", "abc", 400],
    ["Zero unlike post ID", "0", 400],
    ["Overflowing unlike post ID", "2147483648", 400],
    ["Unlike nonexistent post", "2147483647", 404],
  ];

  for (const [name, id, status] of invalidUnlikeCases) {
    await check(`${name} -> ${status}`, async () => {
      const before = await getCounts();

      const response = await request(
        "DELETE",
        `/api/likes/${id}`,
        undefined,
        bob.token,
      );

      assert.equal(response.status, status);
      assert.deepEqual(await getCounts(), before);
    });
  }

  await check("Unlike existing like -> 200", async () => {
    const response = await request(
      "DELETE",
      `/api/likes/${postId}`,
      undefined,
      bob.token,
    );

    assert.equal(response.status, 200);

    assert.deepEqual(response.data, {
      message: "Post unliked successfully",
      liked: false,
      changed: true,
    });
  });

  await check("Unlike removes only current user's like", async () => {
    assert.equal(await hasLike(bob.id, postId), false);

    assert.equal(await hasLike(alice.id, postId), true);

    assert.equal(await hasLike(charlie.id, postId), true);

    assert.equal((await getLikes(postId)).length, 2);
  });

  await check("Repeated unlike is idempotent -> 200", async () => {
    const before = await getCounts();

    const response = await request(
      "DELETE",
      `/api/likes/${postId}`,
      undefined,
      bob.token,
    );

    assert.equal(response.status, 200);

    assert.deepEqual(response.data, {
      message: "Post already unliked",
      liked: false,
      changed: false,
    });

    assert.deepEqual(await getCounts(), before);
  });

  await check("Client cannot spoof ownership during unlike", async () => {
    const before = await getLikes(emptyPostId);

    // Charlie has never liked emptyPostId.
    const response = await request(
      "DELETE",
      `/api/likes/${emptyPostId}`,
      {
        user_id: bob.id,
        userId: bob.id,
      },
      charlie.token,
    );

    assert.equal(response.status, 200);
    assert.equal(response.data.liked, false);
    assert.equal(response.data.changed, false);

    assert.deepEqual(await getLikes(emptyPostId), before);

    assert.equal(await hasLike(bob.id, emptyPostId), true);
  });

  await check("Unlike preserves existing notifications", async () => {
    const notifications = await getLikeNotifications(alice.id);

    assert.equal(notifications.length, 2);
  });

  await check("Re-like after unlike creates one new notification", async () => {
    const before = await getLikeNotifications(alice.id);

    const response = await request(
      "POST",
      `/api/likes/${postId}`,
      undefined,
      bob.token,
    );

    assert.equal(response.status, 201);
    assert.equal(response.data.liked, true);
    assert.equal(response.data.changed, true);

    assert.equal(await hasLike(bob.id, postId), true);

    const after = await getLikeNotifications(alice.id);

    assert.equal(after.length, before.length + 1);

    assert.deepEqual(after.slice(0, before.length), before);

    const newNotification = after.at(-1);

    assert.equal(newNotification.user_id, alice.id);
    assert.equal(newNotification.type, "like");

    assert.equal(newNotification.message, `${bob.username} liked your post`);

    assert.equal(newNotification.is_read, false);
  });

  // ==============================================
  // 6. CROSS-MODULE CONSISTENCY — 4 TESTS
  // ==============================================

  console.log("\n--- Cross-module Consistency ---");

  await check("Post details reflects correct like_count", async () => {
    const response = await request(
      "GET",
      `/api/posts/${postId}`,
      undefined,
      bob.token,
    );

    assert.equal(response.status, 200);
    assert.equal(response.data.post.like_count, 3);

    assert.equal(
      response.data.post.like_count,
      (await getLikes(postId)).length,
    );
  });

  await check("Post details liked_by_me depends on current user", async () => {
    const bobView = await request(
      "GET",
      `/api/posts/${emptyPostId}`,
      undefined,
      bob.token,
    );

    const charlieView = await request(
      "GET",
      `/api/posts/${emptyPostId}`,
      undefined,
      charlie.token,
    );

    assert.equal(bobView.status, 200);
    assert.equal(charlieView.status, 200);

    assert.equal(bobView.data.post.like_count, 2);
    assert.equal(charlieView.data.post.like_count, 2);

    assert.equal(bobView.data.post.liked_by_me, true);
    assert.equal(charlieView.data.post.liked_by_me, false);
  });

  await check("Feed reflects likes and authenticated user state", async () => {
    const response = await request(
      "GET",
      "/api/posts?limit=100",
      undefined,
      bob.token,
    );

    assert.equal(response.status, 200);

    const post = response.data.posts.find((item) => item.post_id === postId);

    assert.ok(post);
    assert.equal(post.like_count, 3);
    assert.equal(post.liked_by_me, true);
  });

  await check(
    "Unlike updates Post API and Likers API consistently",
    async () => {
      const response = await request(
        "DELETE",
        `/api/likes/${postId}`,
        undefined,
        bob.token,
      );

      assert.equal(response.status, 200);
      assert.equal(response.data.changed, true);

      const details = await request(
        "GET",
        `/api/posts/${postId}`,
        undefined,
        bob.token,
      );

      assert.equal(details.status, 200);
      assert.equal(details.data.post.like_count, 2);
      assert.equal(details.data.post.liked_by_me, false);

      const likers = await request(
        "GET",
        `/api/likes/${postId}`,
        undefined,
        bob.token,
      );

      assert.equal(likers.status, 200);

      assert.deepEqual(
        likers.data.likers.map((liker) => liker.user_id).sort((a, b) => a - b),
        [alice.id, charlie.id].sort((a, b) => a - b),
      );

      const feed = await request(
        "GET",
        "/api/posts?limit=100",
        undefined,
        bob.token,
      );

      assert.equal(feed.status, 200);

      const feedPost = feed.data.posts.find((item) => item.post_id === postId);

      assert.ok(feedPost);
      assert.equal(feedPost.like_count, 2);
      assert.equal(feedPost.liked_by_me, false);

      assert.equal((await getLikeNotifications(alice.id)).length, 3);
    },
  );
}

// ------------------------------------------------
// MAIN
// ------------------------------------------------

async function main() {
  let executionError = null;
  let cleanupError = null;
  let countsRestored = false;

  try {
    console.log("\n=== LIKE API INTEGRATION TESTS ===\n");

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

  if (executionError || cleanupError || failed > 0 || passed !== 40) {
    process.exitCode = 1;
  } else {
    console.log("\nALL LIKE API TESTS PASSED");
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
