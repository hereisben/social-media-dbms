"use strict";

require("dotenv").config();

const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const pool = require("../db");

const BASE_URL = process.env.AUTH_TEST_BASE_URL || "http://localhost:5000";

const TEST_DB = "social_media_test";
const suffix = crypto.randomBytes(6).toString("hex");

const password = "DemoPass123!";

const accounts = {
  alice: {
    username: `ca_${suffix}`,
    email: `ca_${suffix}@example.com`,
    password,
  },
  bob: {
    username: `cb_${suffix}`,
    email: `cb_${suffix}@example.com`,
    password,
  },
  charlie: {
    username: `cc_${suffix}`,
    email: `cc_${suffix}@example.com`,
    password,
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
let firstCommentId;
let secondCommentId;
let createdCommentId;
let selfCommentId;
let moderationCommentId;

const initialContent = `Initial comment ${suffix}`;
const createdContent = `Created comment ${suffix}`;
const updatedContent = `Updated comment ${suffix}`;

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

async function getComment(commentId) {
  const result = await pool.query(
    `SELECT comment_id, post_id, user_id, content
     FROM comments
     WHERE comment_id = $1`,
    [commentId],
  );

  return result.rows[0];
}

async function getCommentNotifications(userId) {
  const result = await pool.query(
    `SELECT notification_id, user_id, type,
            message, is_read
     FROM notifications
     WHERE user_id = $1
       AND type = 'comment'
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

  const firstPost = await request(
    "POST",
    "/api/posts",
    { content: `Comment API test post ${suffix}` },
    alice.token,
  );

  assert.equal(firstPost.status, 201);

  postId = firstPost.data.post.post_id;

  const emptyPost = await request(
    "POST",
    "/api/posts",
    { content: `Empty comment test post ${suffix}` },
    alice.token,
  );

  assert.equal(emptyPost.status, 201);

  emptyPostId = emptyPost.data.post.post_id;

  // Direct SQL inserts establish a predictable
  // starting state without comment notifications.
  const first = await pool.query(
    `INSERT INTO comments (post_id, user_id, content)
     VALUES ($1, $2, $3)
     RETURNING comment_id`,
    [postId, bob.id, initialContent],
  );

  firstCommentId = first.rows[0].comment_id;

  const second = await pool.query(
    `INSERT INTO comments (post_id, user_id, content)
     VALUES ($1, $2, $3)
     RETURNING comment_id`,
    [postId, alice.id, "Second initial comment"],
  );

  secondCommentId = second.rows[0].comment_id;

  console.log("Temporary posts:", {
    postId,
    emptyPostId,
  });

  console.log("Initial comments:", {
    firstCommentId,
    secondCommentId,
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
  // 1. AUTHENTICATION — 5 TESTS
  // ==============================================

  console.log("\n--- Authentication ---");

  const protectedRequests = [
    ["GET", `/api/comments/post/${postId}`, undefined],
    ["POST", "/api/comments", { post_id: postId, content: createdContent }],
    ["PATCH", `/api/comments/${firstCommentId}`, { content: updatedContent }],
    ["DELETE", `/api/comments/${firstCommentId}`, undefined],
  ];

  for (const [method, path, body] of protectedRequests) {
    await check(`${method} ${path} without JWT -> 401`, async () => {
      const response = await request(method, path, body);

      assert.equal(response.status, 401);
    });
  }

  await check("Invalid JWT -> 401", async () => {
    const response = await request(
      "GET",
      `/api/comments/post/${postId}`,
      undefined,
      "invalid.token",
    );

    assert.equal(response.status, 401);
  });

  // ==============================================
  // 2. RETRIEVE COMMENTS — 8 TESTS
  // ==============================================

  console.log("\n--- Retrieve Comments ---");

  await check("Retrieve comments -> 200", async () => {
    const response = await request(
      "GET",
      `/api/comments/post/${postId}`,
      undefined,
      alice.token,
    );

    assert.equal(response.status, 200);
    assert.ok(Array.isArray(response.data.comments));
    assert.equal(response.data.comments.length, 2);
  });

  await check("Comments are ordered oldest first", async () => {
    const response = await request(
      "GET",
      `/api/comments/post/${postId}`,
      undefined,
      alice.token,
    );

    assert.equal(response.status, 200);

    assert.deepEqual(
      response.data.comments.map((comment) => comment.comment_id),
      [firstCommentId, secondCommentId],
    );
  });

  await check("Comments contain correct author information", async () => {
    const response = await request(
      "GET",
      `/api/comments/post/${postId}`,
      undefined,
      charlie.token,
    );

    assert.equal(response.status, 200);

    const comment = response.data.comments.find(
      (item) => item.comment_id === firstCommentId,
    );

    assert.ok(comment);
    assert.equal(comment.user_id, bob.id);
    assert.equal(comment.username, bob.username);
    assert.equal(comment.content, initialContent);
    assert.ok(comment.created_at);
  });

  await check("Comments do not expose user credentials", async () => {
    const response = await request(
      "GET",
      `/api/comments/post/${postId}`,
      undefined,
      charlie.token,
    );

    assert.equal(response.status, 200);

    for (const comment of response.data.comments) {
      assert.ok(!("password_hash" in comment));
      assert.ok(!("password" in comment));
      assert.ok(!("email" in comment));
    }
  });

  await check(
    "Existing post without comments returns empty array",
    async () => {
      const response = await request(
        "GET",
        `/api/comments/post/${emptyPostId}`,
        undefined,
        bob.token,
      );

      assert.equal(response.status, 200);
      assert.deepEqual(response.data.comments, []);
    },
  );

  await check("Nonexistent post -> 404", async () => {
    const response = await request(
      "GET",
      "/api/comments/post/2147483647",
      undefined,
      alice.token,
    );

    assert.equal(response.status, 404);
  });

  await check("Invalid post ID -> 400", async () => {
    const response = await request(
      "GET",
      "/api/comments/post/abc",
      undefined,
      alice.token,
    );

    assert.equal(response.status, 400);
  });

  await check("Post ID overflow -> 400", async () => {
    const response = await request(
      "GET",
      "/api/comments/post/2147483648",
      undefined,
      alice.token,
    );

    assert.equal(response.status, 400);
  });

  // ==============================================
  // 3. CREATE COMMENT — 12 TESTS
  // ==============================================

  console.log("\n--- Create Comment ---");

  const invalidCreateCases = [
    ["Missing post ID", { content: createdContent }, 400],
    ["Invalid post ID", { post_id: "abc", content: createdContent }, 400],
    ["Zero post ID", { post_id: 0, content: createdContent }, 400],
    [
      "Nonexistent post",
      {
        post_id: 2147483647,
        content: createdContent,
      },
      404,
    ],
    ["Missing comment content", { post_id: postId }, 400],
    ["Empty comment content", { post_id: postId, content: "" }, 400],
    [
      "Whitespace-only comment content",
      { post_id: postId, content: "   " },
      400,
    ],
    [
      "Invalid comment content datatype",
      { post_id: postId, content: 123 },
      400,
    ],
    [
      "Oversized comment content",
      {
        post_id: postId,
        content: "a".repeat(1001),
      },
      400,
    ],
  ];

  for (const [name, body, status] of invalidCreateCases) {
    await check(`${name} -> ${status}`, async () => {
      const before = await getCounts();

      const response = await request("POST", "/api/comments", body, bob.token);

      assert.equal(response.status, status);

      // Failed requests must not insert comments
      // or produce notifications.
      assert.deepEqual(await getCounts(), before);
    });
  }

  await check("Create valid comment -> 201", async () => {
    const response = await request(
      "POST",
      "/api/comments",
      {
        post_id: postId,
        content: `  ${createdContent}  `,
      },
      bob.token,
    );

    assert.equal(response.status, 201);

    createdCommentId = response.data.comment.comment_id;

    assert.ok(Number.isSafeInteger(createdCommentId));
    assert.ok(createdCommentId > 0);

    assert.equal(response.data.comment.post_id, postId);
    assert.equal(response.data.comment.user_id, bob.id);
    assert.equal(response.data.comment.content, createdContent);

    assert.equal(response.data.message, "Comment created successfully");
  });

  await check("Created comment persisted in database", async () => {
    const comment = await getComment(createdCommentId);

    assert.ok(comment);
    assert.equal(comment.post_id, postId);
    assert.equal(comment.user_id, bob.id);
    assert.equal(comment.content, createdContent);
  });

  await check("Client cannot spoof comment author", async () => {
    const response = await request(
      "POST",
      "/api/comments",
      {
        post_id: postId,
        user_id: alice.id,
        userId: alice.id,
        content: "Comment ownership test",
      },
      bob.token,
    );

    assert.equal(response.status, 201);

    moderationCommentId = response.data.comment.comment_id;

    assert.ok(Number.isSafeInteger(moderationCommentId));

    const comment = await getComment(moderationCommentId);

    assert.ok(comment);
    assert.equal(comment.user_id, bob.id);
  });

  // ==============================================
  // 4. NOTIFICATIONS — 4 TESTS
  // ==============================================

  console.log("\n--- Comment Notifications ---");

  await check("Cross-user comments notify post owner", async () => {
    const notifications = await getCommentNotifications(alice.id);

    // Bob created two comments through the API.
    assert.equal(notifications.length, 2);
  });

  await check("Comment notification fields are correct", async () => {
    const notifications = await getCommentNotifications(alice.id);

    assert.equal(notifications.length, 2);

    for (const notification of notifications) {
      assert.equal(notification.user_id, alice.id);
      assert.equal(notification.type, "comment");

      assert.equal(
        notification.message,
        `${bob.username} commented on your post`,
      );

      assert.equal(notification.is_read, false);
    }
  });

  await check(
    "Comment author and unrelated user receive no notification",
    async () => {
      assert.deepEqual(await getCommentNotifications(bob.id), []);

      assert.deepEqual(await getCommentNotifications(charlie.id), []);
    },
  );

  await check("Commenting on own post creates no notification", async () => {
    const before = await getCommentNotifications(alice.id);

    const response = await request(
      "POST",
      "/api/comments",
      {
        post_id: postId,
        content: "Comment on own post",
      },
      alice.token,
    );

    assert.equal(response.status, 201);

    selfCommentId = response.data.comment.comment_id;

    assert.ok(Number.isSafeInteger(selfCommentId));

    const comment = await getComment(selfCommentId);

    assert.ok(comment);
    assert.equal(comment.user_id, alice.id);

    const after = await getCommentNotifications(alice.id);

    assert.deepEqual(after, before);
  });

  // ==============================================
  // 5. UPDATE COMMENT — 10 TESTS
  // ==============================================

  console.log("\n--- Update Comment ---");

  const invalidUpdateCases = [
    [
      "Invalid comment ID",
      "/api/comments/abc",
      { content: updatedContent },
      400,
    ],
    [
      "Nonexistent comment",
      "/api/comments/2147483647",
      { content: updatedContent },
      404,
    ],
    ["Missing update content", `/api/comments/${createdCommentId}`, {}, 400],
    [
      "Whitespace-only update content",
      `/api/comments/${createdCommentId}`,
      { content: "   " },
      400,
    ],
    [
      "Oversized update content",
      `/api/comments/${createdCommentId}`,
      { content: "a".repeat(1001) },
      400,
    ],
  ];

  for (const [name, path, body, status] of invalidUpdateCases) {
    await check(`${name} -> ${status}`, async () => {
      const before = await getComment(createdCommentId);

      const response = await request("PATCH", path, body, bob.token);

      assert.equal(response.status, status);

      assert.deepEqual(await getComment(createdCommentId), before);
    });
  }

  await check("Comment author updates own comment -> 200", async () => {
    const notificationsBefore = await getCommentNotifications(alice.id);

    const response = await request(
      "PATCH",
      `/api/comments/${createdCommentId}`,
      { content: updatedContent },
      bob.token,
    );

    assert.equal(response.status, 200);

    assert.equal(response.data.comment.comment_id, createdCommentId);

    assert.equal(response.data.comment.content, updatedContent);

    // Editing a comment must not create
    // another notification.
    assert.deepEqual(
      await getCommentNotifications(alice.id),
      notificationsBefore,
    );
  });

  await check("Updated comment persisted in database", async () => {
    const comment = await getComment(createdCommentId);

    assert.ok(comment);
    assert.equal(comment.content, updatedContent);
    assert.equal(comment.user_id, bob.id);
    assert.equal(comment.post_id, postId);
  });

  await check("Post owner cannot edit another user's comment", async () => {
    const response = await request(
      "PATCH",
      `/api/comments/${createdCommentId}`,
      { content: "Unauthorized owner edit" },
      alice.token,
    );

    assert.equal(response.status, 404);

    const comment = await getComment(createdCommentId);

    assert.equal(comment.content, updatedContent);
  });

  await check("Unrelated user cannot edit comment", async () => {
    const response = await request(
      "PATCH",
      `/api/comments/${createdCommentId}`,
      { content: "Unauthorized third-party edit" },
      charlie.token,
    );

    assert.equal(response.status, 404);

    const comment = await getComment(createdCommentId);

    assert.equal(comment.content, updatedContent);
  });

  await check(
    "Client cannot spoof comment ownership during update",
    async () => {
      const response = await request(
        "PATCH",
        `/api/comments/${createdCommentId}`,
        {
          user_id: bob.id,
          userId: bob.id,
          content: "Spoofed comment edit",
        },
        charlie.token,
      );

      assert.equal(response.status, 404);

      const comment = await getComment(createdCommentId);

      assert.equal(comment.content, updatedContent);
      assert.equal(comment.user_id, bob.id);
    },
  );

  // ==============================================
  // 6. DELETE COMMENT — 10 TESTS
  // ==============================================

  console.log("\n--- Delete Comment ---");

  await check("Invalid comment ID -> 400", async () => {
    const response = await request(
      "DELETE",
      "/api/comments/abc",
      undefined,
      bob.token,
    );

    assert.equal(response.status, 400);
  });

  await check("Zero comment ID -> 400", async () => {
    const response = await request(
      "DELETE",
      "/api/comments/0",
      undefined,
      bob.token,
    );

    assert.equal(response.status, 400);
  });

  await check("Nonexistent comment -> 404", async () => {
    const response = await request(
      "DELETE",
      "/api/comments/2147483647",
      undefined,
      bob.token,
    );

    assert.equal(response.status, 404);
  });

  await check("Unrelated user cannot delete comment", async () => {
    const before = await getComment(createdCommentId);

    assert.ok(before);

    const response = await request(
      "DELETE",
      `/api/comments/${createdCommentId}`,
      undefined,
      charlie.token,
    );

    assert.equal(response.status, 404);

    assert.deepEqual(await getComment(createdCommentId), before);
  });

  await check("Client cannot spoof ownership during deletion", async () => {
    const response = await request(
      "DELETE",
      `/api/comments/${createdCommentId}`,
      {
        user_id: bob.id,
        userId: bob.id,
      },
      charlie.token,
    );

    assert.equal(response.status, 404);
    assert.ok(await getComment(createdCommentId));
  });

  await check("Comment author deletes own comment -> 200", async () => {
    const response = await request(
      "DELETE",
      `/api/comments/${createdCommentId}`,
      undefined,
      bob.token,
    );

    assert.equal(response.status, 200);

    assert.equal(response.data.message, "Comment deleted successfully");
  });

  await check("Deleted comment no longer exists in database", async () => {
    assert.equal(await getComment(createdCommentId), undefined);
  });

  await check("Deleting an already deleted comment -> 404", async () => {
    const response = await request(
      "DELETE",
      `/api/comments/${createdCommentId}`,
      undefined,
      bob.token,
    );

    assert.equal(response.status, 404);
  });

  await check("Post owner can delete another user's comment", async () => {
    const before = await getComment(moderationCommentId);

    assert.ok(before);
    assert.equal(before.user_id, bob.id);

    const response = await request(
      "DELETE",
      `/api/comments/${moderationCommentId}`,
      undefined,
      alice.token,
    );

    assert.equal(response.status, 200);

    assert.equal(await getComment(moderationCommentId), undefined);
  });

  await check(
    "Comment deletion preserves post, users and notifications",
    async () => {
      const response = await request(
        "GET",
        `/api/posts/${postId}`,
        undefined,
        alice.token,
      );

      assert.equal(response.status, 200);
      assert.equal(response.data.post.comment_count, 3);

      const comments = await request(
        "GET",
        `/api/comments/post/${postId}`,
        undefined,
        charlie.token,
      );

      assert.equal(comments.status, 200);

      assert.deepEqual(
        comments.data.comments.map((comment) => comment.comment_id),
        [firstCommentId, secondCommentId, selfCommentId],
      );

      const users = await pool.query(
        `SELECT user_id
       FROM users
       WHERE user_id = ANY($1::int[])`,
        [[alice.id, bob.id, charlie.id]],
      );

      assert.equal(users.rowCount, 3);

      const notifications = await getCommentNotifications(alice.id);

      // Existing notifications are intentionally retained.
      assert.equal(notifications.length, 2);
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
    console.log("\n=== COMMENT API INTEGRATION TESTS ===\n");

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

  if (executionError || cleanupError || failed > 0 || passed !== 49) {
    process.exitCode = 1;
  } else {
    console.log("\nALL COMMENT API TESTS PASSED");
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
