"use strict";

require("dotenv").config();

const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const pool = require("../db");

const BASE_URL = process.env.AUTH_TEST_BASE_URL || "http://localhost:5000";

const TEST_DB = "social_media_test";
const suffix = crypto.randomBytes(6).toString("hex");

const accounts = Object.fromEntries(
  ["alice", "bob", "charlie"].map((name) => [
    name,
    {
      username: `n_${name}_${suffix}`,
      email: `n_${name}_${suffix}@example.com`,
      password: "DemoPass123!",
    },
  ]),
);

const users = {};

let passed = 0;
let failed = 0;
let baseline;
let environmentVerified = false;

let aliceRows;
let bobRows;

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

async function api(method, path, user, body) {
  return request(method, `/api/notifications${path}`, body, user.token);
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

async function getNotifications(user) {
  const result = await pool.query(
    `SELECT notification_id, user_id, type,
            message, is_read, created_at
     FROM notifications
     WHERE user_id = $1
     ORDER BY created_at DESC, notification_id DESC`,
    [user.id],
  );

  return result.rows;
}

async function getNotification(id) {
  const result = await pool.query(
    `SELECT notification_id, user_id, type,
            message, is_read, created_at
     FROM notifications
     WHERE notification_id = $1`,
    [id],
  );

  return result.rows[0] || null;
}

async function getUnread(user) {
  const response = await api("GET", "/unread-count", user);

  assert.equal(response.status, 200);
  assert.ok(Number.isInteger(response.data.unread));

  return response.data.unread;
}

async function expectRejected(method, path, user, status, body) {
  const before = await getCounts();

  const snapshots = await Promise.all(
    Object.values(users).map(getNotifications),
  );

  const response = await api(method, path, user, body);

  assert.equal(response.status, status);
  assert.deepEqual(await getCounts(), before);

  const after = await Promise.all(Object.values(users).map(getNotifications));

  assert.deepEqual(after, snapshots);
}

function ids(rows) {
  return rows.map((row) => row.notification_id);
}

function publicNotification(row) {
  return {
    notification_id: row.notification_id,
    type: row.type,
    message: row.message,
    is_read: row.is_read,
    created_at: row.created_at.toISOString(),
  };
}

// ------------------------------------------------
// SETUP AND CLEANUP
// ------------------------------------------------

async function setup() {
  for (const name of Object.keys(accounts)) {
    users[name] = await registerAccount(accounts[name]);
  }

  const { alice, bob } = users;

  console.log(
    "Temporary users:",
    Object.fromEntries(
      Object.entries(users).map(([name, user]) => [name, user.id]),
    ),
  );

  const types = ["like", "comment", "friend_request", "friend_accepted"];

  // Alice: 25 notifications.
  // First two records are read.
  // Remaining 23 records are unread.
  //
  // All rows use an identical timestamp so we can
  // verify secondary ordering by notification_id.
  const timestamp = "2026-01-01T12:00:00.000Z";

  for (let i = 0; i < 25; i++) {
    await pool.query(
      `INSERT INTO notifications
         (user_id, type, message, is_read, created_at)
       VALUES ($1, $2, $3, $4, $5)`,
      [
        alice.id,
        types[i % types.length],
        `Alice test notification ${i + 1}`,
        i < 2,
        timestamp,
      ],
    );
  }

  // Bob: one read and one unread notification.
  await pool.query(
    `INSERT INTO notifications
       (user_id, type, message, is_read, created_at)
     VALUES
       ($1, 'like', 'Bob read notification', TRUE, $2),
       ($1, 'comment', 'Bob unread notification', FALSE, $2)`,
    [bob.id, timestamp],
  );

  aliceRows = await getNotifications(alice);
  bobRows = await getNotifications(bob);

  assert.equal(aliceRows.length, 25);
  assert.equal(bobRows.length, 2);

  console.log("Initial notification records:", {
    alice: aliceRows.length,
    bob: bobRows.length,
    charlie: 0,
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
  const { alice, bob, charlie } = users;

  const aliceUnreadId = aliceRows.find((row) => !row.is_read).notification_id;

  const aliceReadId = aliceRows.find((row) => row.is_read).notification_id;

  const bobUnreadId = bobRows.find((row) => !row.is_read).notification_id;

  const bobReadId = bobRows.find((row) => row.is_read).notification_id;

  // ==============================================
  // 1. AUTHENTICATION — 7 TESTS
  // ==============================================

  console.log("\n--- Authentication ---");

  const protectedEndpoints = [
    ["GET", ""],
    ["GET", "/unread-count"],
    ["PATCH", `/${aliceUnreadId}/read`],
    ["PATCH", "/read-all"],
    ["DELETE", `/${aliceUnreadId}`],
    ["DELETE", "/read"],
  ];

  for (const [method, path] of protectedEndpoints) {
    await check(
      `${method} /api/notifications${path} without JWT -> 401`,
      async () => {
        const before = await getCounts();
        const beforeAlice = await getNotifications(alice);

        const response = await request(method, `/api/notifications${path}`);

        assert.equal(response.status, 401);
        assert.deepEqual(await getCounts(), before);

        assert.deepEqual(await getNotifications(alice), beforeAlice);
      },
    );
  }

  await check("Invalid JWT -> 401", async () => {
    const response = await request(
      "GET",
      "/api/notifications",
      undefined,
      "invalid.token",
    );

    assert.equal(response.status, 401);
  });

  // ==============================================
  // 2. LIST NOTIFICATIONS — 10 TESTS
  // ==============================================

  console.log("\n--- List Notifications ---");

  await check("Default notification limit is 20", async () => {
    const response = await api("GET", "", alice);

    assert.equal(response.status, 200);
    assert.ok(Array.isArray(response.data.notifications));
    assert.equal(response.data.notifications.length, 20);
  });

  await check("Custom notification limit is respected", async () => {
    const response = await api("GET", "?limit=5", alice);

    assert.equal(response.status, 200);
    assert.equal(response.data.notifications.length, 5);

    assert.deepEqual(
      ids(response.data.notifications),
      ids(aliceRows.slice(0, 5)),
    );
  });

  await check("Maximum limit returns all 25 available records", async () => {
    const response = await api("GET", "?limit=100", alice);

    assert.equal(response.status, 200);
    assert.equal(response.data.notifications.length, 25);
  });

  await check("Notification ID breaks identical timestamp ties", async () => {
    const response = await api("GET", "?limit=100", alice);

    assert.equal(response.status, 200);

    const returnedIds = ids(response.data.notifications);

    assert.deepEqual(returnedIds, ids(aliceRows));

    assert.deepEqual(
      returnedIds,
      [...returnedIds].sort((a, b) => b - a),
    );
  });

  await check("Notification fields and values match database", async () => {
    const response = await api("GET", "?limit=100", alice);

    assert.equal(response.status, 200);

    assert.deepEqual(
      response.data.notifications,
      aliceRows.map(publicNotification),
    );

    const types = new Set(response.data.notifications.map((row) => row.type));

    assert.deepEqual(
      types,
      new Set(["like", "comment", "friend_request", "friend_accepted"]),
    );
  });

  await check("Users can retrieve only their own notifications", async () => {
    const response = await api("GET", "?limit=100", bob);

    assert.equal(response.status, 200);

    assert.deepEqual(
      response.data.notifications,
      bobRows.map(publicNotification),
    );

    const aliceIds = ids(aliceRows);

    for (const row of response.data.notifications) {
      assert.ok(!aliceIds.includes(row.notification_id));
    }
  });

  await check(
    "Client cannot override notification owner using query parameters",
    async () => {
      const response = await api(
        "GET",
        `?user_id=${alice.id}&userId=${alice.id}`,
        bob,
      );

      assert.equal(response.status, 200);

      assert.deepEqual(ids(response.data.notifications), ids(bobRows));
    },
  );

  await check("User without notifications receives empty array", async () => {
    const response = await api("GET", "", charlie);

    assert.equal(response.status, 200);
    assert.deepEqual(response.data.notifications, []);
  });

  await check("Zero and negative limits -> 400", async () => {
    for (const limit of ["0", "-1"]) {
      const response = await api("GET", `?limit=${limit}`, alice);

      assert.equal(response.status, 400);
    }
  });

  await check("Invalid and excessive limits -> 400", async () => {
    for (const limit of ["abc", "1.5", "101"]) {
      const response = await api("GET", `?limit=${limit}`, alice);

      assert.equal(response.status, 400);
    }
  });

  // ==============================================
  // 3. UNREAD COUNT — 5 TESTS
  // ==============================================

  console.log("\n--- Unread Count ---");

  await check("Alice has 23 unread notifications", async () => {
    assert.equal(await getUnread(alice), 23);
  });

  await check("Bob has one unread notification", async () => {
    assert.equal(await getUnread(bob), 1);
  });

  await check("User without notifications has unread count zero", async () => {
    assert.equal(await getUnread(charlie), 0);
  });

  await check(
    "Unread count is independent of notification list limit",
    async () => {
      const response = await api("GET", "?limit=5", alice);

      assert.equal(response.status, 200);
      assert.equal(response.data.notifications.length, 5);
      assert.equal(await getUnread(alice), 23);
    },
  );

  await check("Unread count ignores spoofed user identity", async () => {
    const response = await api(
      "GET",
      `/unread-count?user_id=${alice.id}&userId=${alice.id}`,
      bob,
    );

    assert.equal(response.status, 200);
    assert.deepEqual(response.data, { unread: 1 });
  });

  // ==============================================
  // 4. MARK ONE AS READ — 10 TESTS
  // ==============================================

  console.log("\n--- Mark One as Read ---");

  for (const [name, id] of [
    ["Invalid notification ID", "abc"],
    ["Zero notification ID", "0"],
    ["Overflowing notification ID", "2147483648"],
  ]) {
    await check(`${name} -> 400`, async () => {
      await expectRejected("PATCH", `/${id}/read`, alice, 400);
    });
  }

  await check("Mark nonexistent notification -> 404", async () => {
    await expectRejected("PATCH", "/2147483647/read", alice, 404);
  });

  await check("Cannot mark another user's notification as read", async () => {
    await expectRejected("PATCH", `/${aliceUnreadId}/read`, bob, 404);
  });

  await check(
    "Spoofed notification owner cannot bypass authorization",
    async () => {
      await expectRejected("PATCH", `/${aliceUnreadId}/read`, bob, 404, {
        user_id: alice.id,
        userId: alice.id,
        is_read: true,
      });
    },
  );

  await check("Mark owned notification as read -> 200", async () => {
    const response = await api("PATCH", `/${aliceUnreadId}/read`, alice);

    assert.equal(response.status, 200);

    assert.deepEqual(response.data, {
      message: "Notification marked as read",
      notification_id: aliceUnreadId,
      is_read: true,
    });
  });

  await check("Mark-read persists and decreases unread count", async () => {
    const row = await getNotification(aliceUnreadId);

    assert.ok(row);
    assert.equal(row.user_id, alice.id);
    assert.equal(row.is_read, true);

    assert.equal(await getUnread(alice), 22);

    assert.equal((await getNotifications(alice)).length, 25);

    assert.equal(await getUnread(bob), 1);
  });

  await check("Repeated mark-read is idempotent -> 200", async () => {
    const before = await getNotifications(alice);

    const response = await api("PATCH", `/${aliceUnreadId}/read`, alice);

    assert.equal(response.status, 200);
    assert.equal(response.data.is_read, true);
    assert.equal(await getUnread(alice), 22);

    assert.deepEqual(await getNotifications(alice), before);
  });

  await check(
    "Marking an initially read notification leaves count unchanged",
    async () => {
      const response = await api("PATCH", `/${aliceReadId}/read`, alice);

      assert.equal(response.status, 200);
      assert.equal(response.data.is_read, true);
      assert.equal(await getUnread(alice), 22);
    },
  );

  // ==============================================
  // 5. MARK ALL AS READ — 6 TESTS
  // ==============================================

  console.log("\n--- Mark All as Read ---");

  await check("Mark all read for empty account returns zero", async () => {
    const response = await api("PATCH", "/read-all", charlie);

    assert.equal(response.status, 200);
    assert.equal(response.data.updated_count, 0);
  });

  await check("Mark all remaining unread notifications -> 200", async () => {
    const response = await api("PATCH", "/read-all", alice, {
      user_id: bob.id,
      userId: bob.id,
    });

    assert.equal(response.status, 200);

    assert.deepEqual(response.data, {
      message: "All notifications marked as read",
      updated_count: 22,
    });
  });

  await check("Mark all read resets unread badge to zero", async () => {
    assert.equal(await getUnread(alice), 0);
  });

  await check(
    "Mark all read preserves records and updates every unread row",
    async () => {
      const rows = await getNotifications(alice);

      assert.equal(rows.length, 25);

      assert.ok(rows.every((row) => row.is_read === true));

      assert.deepEqual(
        rows,
        aliceRows.map((row) => ({ ...row, is_read: true })),
      );
    },
  );

  await check(
    "Mark all read cannot affect another user's notifications",
    async () => {
      assert.deepEqual(await getNotifications(bob), bobRows);

      assert.equal(await getUnread(bob), 1);
    },
  );

  await check("Repeated mark-all returns updated_count zero", async () => {
    const before = await getNotifications(alice);

    const response = await api("PATCH", "/read-all", alice);

    assert.equal(response.status, 200);
    assert.equal(response.data.updated_count, 0);

    assert.deepEqual(await getNotifications(alice), before);
  });

  // ==============================================
  // 6. DELETE ONE NOTIFICATION — 9 TESTS
  // ==============================================

  console.log("\n--- Delete One Notification ---");

  for (const [name, id] of [
    ["Invalid delete notification ID", "abc"],
    ["Zero delete notification ID", "0"],
    ["Overflowing delete notification ID", "2147483648"],
  ]) {
    await check(`${name} -> 400`, async () => {
      await expectRejected("DELETE", `/${id}`, alice, 400);
    });
  }

  await check("Delete nonexistent notification -> 404", async () => {
    await expectRejected("DELETE", "/2147483647", alice, 404);
  });

  await check("Cannot delete another user's notification", async () => {
    await expectRejected("DELETE", `/${aliceReadId}`, bob, 404);
  });

  await check("Spoofed user identity cannot authorize deletion", async () => {
    await expectRejected("DELETE", `/${bobUnreadId}`, alice, 404, {
      user_id: bob.id,
      userId: bob.id,
    });
  });

  await check("Delete owned notification -> 200", async () => {
    const response = await api("DELETE", `/${aliceReadId}`, alice);

    assert.equal(response.status, 200);

    assert.deepEqual(response.data, {
      message: "Notification deleted successfully",
      notification_id: aliceReadId,
    });
  });

  await check(
    "Deleted notification is removed from database and list",
    async () => {
      assert.equal(await getNotification(aliceReadId), null);

      const response = await api("GET", "?limit=100", alice);

      assert.equal(response.status, 200);
      assert.equal(response.data.notifications.length, 24);

      assert.ok(!ids(response.data.notifications).includes(aliceReadId));

      assert.equal(await getUnread(alice), 0);

      assert.deepEqual(await getNotifications(bob), bobRows);
    },
  );

  await check("Repeated deletion -> 404", async () => {
    await expectRejected("DELETE", `/${aliceReadId}`, alice, 404);
  });

  // ==============================================
  // 7. CLEAR READ NOTIFICATIONS — 6 TESTS
  // ==============================================

  console.log("\n--- Clear Read Notifications ---");

  await check("Clear read for mixed notification list -> 200", async () => {
    const response = await api("DELETE", "/read", bob, {
      user_id: alice.id,
      userId: alice.id,
    });

    assert.equal(response.status, 200);

    assert.deepEqual(response.data, {
      message: "Read notifications cleared successfully",
      deleted_count: 1,
    });
  });

  await check("Clear read preserves unread notifications", async () => {
    assert.equal(await getNotification(bobReadId), null);

    const rows = await getNotifications(bob);

    assert.deepEqual(
      rows,
      bobRows.filter((row) => !row.is_read),
    );

    assert.equal(await getUnread(bob), 1);
  });

  await check("Clear read affects only authenticated user", async () => {
    const rows = await getNotifications(alice);

    assert.deepEqual(
      rows,
      aliceRows
        .filter((row) => row.notification_id !== aliceReadId)
        .map((row) => ({ ...row, is_read: true })),
    );
  });

  await check("Repeated clear read returns deleted_count zero", async () => {
    const before = await getNotifications(bob);

    const response = await api("DELETE", "/read", bob);

    assert.equal(response.status, 200);
    assert.equal(response.data.deleted_count, 0);

    assert.deepEqual(await getNotifications(bob), before);
  });

  await check("Clear all 24 read notifications", async () => {
    const response = await api("DELETE", "/read", alice);

    assert.equal(response.status, 200);
    assert.equal(response.data.deleted_count, 24);

    assert.deepEqual(await getNotifications(alice), []);
  });

  await check("Clear read for empty account remains successful", async () => {
    const response = await api("DELETE", "/read", charlie);

    assert.equal(response.status, 200);
    assert.equal(response.data.deleted_count, 0);
    assert.equal(await getUnread(charlie), 0);
  });

  // ==============================================
  // 8. CROSS-MODULE CONSISTENCY — 7 TESTS
  // ==============================================

  console.log("\n--- Cross-module Consistency ---");

  let postId;
  let commentNotification;
  let likeNotification;
  let requestNotification;
  let acceptedNotification;

  await check(
    "Comment API creates a readable comment notification",
    async () => {
      const post = await request(
        "POST",
        "/api/posts",
        { content: `Notification test post ${suffix}` },
        alice.token,
      );

      assert.equal(post.status, 201);

      postId = post.data.post.post_id;

      const comment = await request(
        "POST",
        "/api/comments",
        {
          post_id: postId,
          content: "Notification integration test comment",
        },
        bob.token,
      );

      assert.equal(comment.status, 201);

      const response = await api("GET", "", alice);

      assert.equal(response.status, 200);
      assert.equal(response.data.notifications.length, 1);

      commentNotification = response.data.notifications[0];

      assert.equal(commentNotification.type, "comment");

      assert.equal(
        commentNotification.message,
        `${bob.username} commented on your post`,
      );

      assert.equal(commentNotification.is_read, false);
      assert.equal(await getUnread(alice), 1);
    },
  );

  await check("Like API creates a readable like notification", async () => {
    const like = await request(
      "POST",
      `/api/likes/${postId}`,
      undefined,
      bob.token,
    );

    assert.equal(like.status, 201);

    const response = await api("GET", "", alice);

    assert.equal(response.status, 200);
    assert.equal(response.data.notifications.length, 2);

    likeNotification = response.data.notifications.find(
      (row) => row.type === "like",
    );

    assert.ok(likeNotification);

    assert.equal(likeNotification.message, `${bob.username} liked your post`);

    assert.equal(likeNotification.is_read, false);
    assert.equal(await getUnread(alice), 2);
  });

  await check(
    "Friendship API creates a friend-request notification",
    async () => {
      const sent = await request(
        "POST",
        `/api/friendships/${alice.id}`,
        undefined,
        bob.token,
      );

      assert.equal(sent.status, 201);

      const response = await api("GET", "", alice);

      assert.equal(response.status, 200);
      assert.equal(response.data.notifications.length, 3);

      requestNotification = response.data.notifications.find(
        (row) => row.type === "friend_request",
      );

      assert.ok(requestNotification);

      assert.equal(
        requestNotification.message,
        `${bob.username} sent you a friend request`,
      );

      assert.equal(requestNotification.is_read, false);
      assert.equal(await getUnread(alice), 3);
    },
  );

  await check(
    "Accepting friendship creates notification for original requester",
    async () => {
      const accepted = await request(
        "PATCH",
        `/api/friendships/${bob.id}/accept`,
        undefined,
        alice.token,
      );

      assert.equal(accepted.status, 200);

      const response = await api("GET", "", bob);

      assert.equal(response.status, 200);
      assert.equal(response.data.notifications.length, 2);

      acceptedNotification = response.data.notifications.find(
        (row) => row.type === "friend_accepted",
      );

      assert.ok(acceptedNotification);

      assert.equal(
        acceptedNotification.message,
        `${alice.username} accepted your friend request`,
      );

      assert.equal(acceptedNotification.is_read, false);
      assert.equal(await getUnread(bob), 2);
      assert.equal(await getUnread(alice), 3);
    },
  );

  await check(
    "Generated notifications are ordered and isolated by owner",
    async () => {
      const aliceView = await api("GET", "", alice);
      const bobView = await api("GET", "", bob);
      const charlieView = await api("GET", "", charlie);

      assert.equal(aliceView.status, 200);
      assert.equal(bobView.status, 200);
      assert.equal(charlieView.status, 200);

      assert.deepEqual(ids(aliceView.data.notifications), [
        requestNotification.notification_id,
        likeNotification.notification_id,
        commentNotification.notification_id,
      ]);

      assert.deepEqual(ids(bobView.data.notifications), [
        acceptedNotification.notification_id,
        bobUnreadId,
      ]);

      assert.deepEqual(charlieView.data.notifications, []);

      assert.equal(await getUnread(charlie), 0);
    },
  );

  await check(
    "Generated notification can be marked read and cleared",
    async () => {
      const marked = await api(
        "PATCH",
        `/${commentNotification.notification_id}/read`,
        alice,
      );

      assert.equal(marked.status, 200);
      assert.equal(marked.data.is_read, true);
      assert.equal(await getUnread(alice), 2);

      const cleared = await api("DELETE", "/read", alice);

      assert.equal(cleared.status, 200);
      assert.equal(cleared.data.deleted_count, 1);

      assert.equal(
        await getNotification(commentNotification.notification_id),
        null,
      );

      assert.equal(await getUnread(alice), 2);

      const response = await api("GET", "", alice);

      assert.equal(response.status, 200);

      assert.deepEqual(ids(response.data.notifications), [
        requestNotification.notification_id,
        likeNotification.notification_id,
      ]);
    },
  );

  await check(
    "Deleting unread notification updates badge without deleting source data",
    async () => {
      const removed = await api(
        "DELETE",
        `/${likeNotification.notification_id}`,
        alice,
      );

      assert.equal(removed.status, 200);
      assert.equal(await getUnread(alice), 1);

      assert.equal(
        await getNotification(likeNotification.notification_id),
        null,
      );

      const post = await request(
        "GET",
        `/api/posts/${postId}`,
        undefined,
        bob.token,
      );

      assert.equal(post.status, 200);
      assert.equal(post.data.post.like_count, 1);
      assert.equal(post.data.post.comment_count, 1);
      assert.equal(post.data.post.liked_by_me, true);

      const relationship = await request(
        "GET",
        `/api/friendships/status/${bob.id}`,
        undefined,
        alice.token,
      );

      assert.equal(relationship.status, 200);

      assert.equal(relationship.data.relationship.status, "accepted");

      const aliceView = await api("GET", "", alice);

      assert.equal(aliceView.status, 200);

      assert.deepEqual(ids(aliceView.data.notifications), [
        requestNotification.notification_id,
      ]);

      assert.equal(await getUnread(bob), 2);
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
    console.log("\n=== NOTIFICATION API INTEGRATION TESTS ===\n");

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

  if (executionError || cleanupError || failed > 0 || passed !== 60) {
    process.exitCode = 1;
  } else {
    console.log("\nALL NOTIFICATION API TESTS PASSED");
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
