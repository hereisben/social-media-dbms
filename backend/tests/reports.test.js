"use strict";

require("dotenv").config();

const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const pool = require("../db");

const BASE_URL = process.env.AUTH_TEST_BASE_URL || "http://localhost:5000";

const TEST_DB = "social_media_test";
const suffix = crypto.randomBytes(6).toString("hex");

const accounts = Object.fromEntries(
  ["alice", "bob", "charlie", "david", "emma"].map((name) => [
    name,
    {
      username: `r_${name}_${suffix}`,
      email: `r_${name}_${suffix}@example.com`,
      password: "DemoPass123!",
    },
  ]),
);

const users = {};
const posts = {};

let passed = 0;
let failed = 0;
let baseline;
let environmentVerified = false;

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

async function report(path, user = users.alice) {
  return request("GET", `/api/reports${path}`, undefined, user.token);
}

async function topPosts(limit = 100, user = users.alice) {
  const response = await report(`/top-posts?limit=${limit}`, user);

  assert.equal(response.status, 200);
  assert.ok(Array.isArray(response.data.posts));

  return response.data.posts;
}

async function activeUsers(limit = 100, user = users.alice) {
  const response = await report(`/active-users?limit=${limit}`, user);

  assert.equal(response.status, 200);
  assert.ok(Array.isArray(response.data.users));

  return response.data.users;
}

async function usersWithoutPosts(user = users.alice) {
  const response = await report("/users-without-posts", user);

  assert.equal(response.status, 200);
  assert.ok(Array.isArray(response.data.users));

  return response.data.users;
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
  const result = await pool.query(
    `INSERT INTO posts (user_id, content)
     VALUES ($1, $2)
     RETURNING post_id, user_id, content`,
    [user.id, content],
  );

  return result.rows[0];
}

async function createComment(user, post, content) {
  await pool.query(
    `INSERT INTO comments (post_id, user_id, content)
     VALUES ($1, $2, $3)`,
    [post.post_id, user.id, content],
  );
}

async function createLike(user, post) {
  await pool.query(
    `INSERT INTO likes (user_id, post_id)
     VALUES ($1, $2)`,
    [user.id, post.post_id],
  );
}

function findPost(rows, post) {
  const row = rows.find((item) => item.post_id === post.post_id);

  assert.ok(row, `Post ${post.post_id} missing from report`);

  return row;
}

function findUser(rows, user) {
  const row = rows.find((item) => item.user_id === user.id);

  assert.ok(row, `User ${user.username} missing from report`);

  return row;
}

function assertActivity(row, user, postCount, commentCount) {
  assert.deepEqual(row, {
    user_id: user.id,
    username: user.username,
    posts: postCount,
    comments: commentCount,
    activity: postCount + commentCount,
  });
}

// ------------------------------------------------
// INDEPENDENT SQL REFERENCE QUERIES
// ------------------------------------------------

// Use correlated subqueries rather than the
// production JOIN + GROUP BY implementation.
async function expectedTopPosts(limit = 100) {
  const result = await pool.query(
    `SELECT p.post_id,
            p.content,
            u.username,
            (
              SELECT COUNT(*)::int
              FROM likes l
              WHERE l.post_id = p.post_id
            ) AS like_count
     FROM posts p
     JOIN users u ON u.user_id = p.user_id
     ORDER BY like_count DESC, p.post_id ASC
     LIMIT $1`,
    [limit],
  );

  return result.rows;
}

// Count posts and comments separately to avoid
// reproducing the production JOIN multiplication.
async function expectedActiveUsers(limit = 100) {
  const result = await pool.query(
    `WITH counts AS (
       SELECT u.user_id,
              u.username,
              (
                SELECT COUNT(*)::int
                FROM posts p
                WHERE p.user_id = u.user_id
              ) AS posts,
              (
                SELECT COUNT(*)::int
                FROM comments c
                WHERE c.user_id = u.user_id
              ) AS comments
       FROM users u
     )
     SELECT user_id,
            username,
            posts,
            comments,
            posts + comments AS activity
     FROM counts
     ORDER BY activity DESC, username ASC
     LIMIT $1`,
    [limit],
  );

  return result.rows;
}

// Use LEFT JOIN instead of the production
// correlated NOT EXISTS implementation.
async function expectedUsersWithoutPosts() {
  const result = await pool.query(`
    SELECT u.user_id, u.username
    FROM users u
    LEFT JOIN posts p ON p.user_id = u.user_id
    WHERE p.post_id IS NULL
    ORDER BY u.username ASC
  `);

  return result.rows;
}

// ------------------------------------------------
// SETUP AND CLEANUP
// ------------------------------------------------

async function setup() {
  for (const name of Object.keys(accounts)) {
    users[name] = await registerAccount(accounts[name]);
  }

  const { alice, bob, charlie, david, emma } = users;

  console.log(
    "Temporary users:",
    Object.fromEntries(
      Object.entries(users).map(([name, user]) => [name, user.id]),
    ),
  );

  // Four posts, inserted in deterministic ID order.
  posts.alice1 = await createPost(alice, `Alice first report post ${suffix}`);

  posts.alice2 = await createPost(alice, `Alice second report post ${suffix}`);

  posts.bob1 = await createPost(bob, `Bob report post ${suffix}`);

  posts.david1 = await createPost(david, `David report post ${suffix}`);

  // Alice Post 1: four likes.
  for (const user of [bob, charlie, david, emma]) {
    await createLike(user, posts.alice1);
  }

  // Alice Post 2: two likes.
  for (const user of [bob, charlie]) {
    await createLike(user, posts.alice2);
  }

  // Bob Post 1: two likes.
  for (const user of [alice, charlie]) {
    await createLike(user, posts.bob1);
  }

  // David Post 1: zero likes.

  // Alice: two posts + three comments.
  await createComment(alice, posts.bob1, "Alice comment 1");
  await createComment(alice, posts.david1, "Alice comment 2");
  await createComment(alice, posts.alice1, "Alice comment 3");

  // Bob: one post + two comments.
  await createComment(bob, posts.alice1, "Bob comment 1");
  await createComment(bob, posts.alice2, "Bob comment 2");

  // Charlie: zero posts + three comments.
  await createComment(charlie, posts.alice1, "Charlie comment 1");
  await createComment(charlie, posts.alice2, "Charlie comment 2");
  await createComment(charlie, posts.bob1, "Charlie comment 3");

  // David: one post + zero comments.
  // Emma: zero posts + zero comments, but one like.

  console.log(
    "Temporary posts:",
    Object.fromEntries(
      Object.entries(posts).map(([name, post]) => [name, post.post_id]),
    ),
  );

  const afterSetup = await getCounts();

  assert.equal(afterSetup.users, baseline.users + 5);
  assert.equal(afterSetup.posts, baseline.posts + 4);
  assert.equal(afterSetup.comments, baseline.comments + 8);
  assert.equal(afterSetup.likes, baseline.likes + 8);
  assert.equal(afterSetup.friendships, baseline.friendships);
  assert.equal(afterSetup.notifications, baseline.notifications);

  console.log("Initial test records:", {
    users: 5,
    posts: 4,
    comments: 8,
    likes: 8,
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
  const { alice, bob, charlie, david, emma } = users;

  // ==============================================
  // 1. AUTHENTICATION — 4 TESTS
  // ==============================================

  console.log("\n--- Authentication ---");

  for (const path of ["/top-posts", "/active-users", "/users-without-posts"]) {
    await check(`GET /api/reports${path} without JWT -> 401`, async () => {
      const response = await request("GET", `/api/reports${path}`);

      assert.equal(response.status, 401);
    });
  }

  await check("Invalid JWT rejected by all report endpoints", async () => {
    for (const path of [
      "/top-posts",
      "/active-users",
      "/users-without-posts",
    ]) {
      const response = await request(
        "GET",
        `/api/reports${path}`,
        undefined,
        "invalid.token",
      );

      assert.equal(response.status, 401);
    }
  });

  // ==============================================
  // 2. TOP POSTS — 12 TESTS
  // ==============================================

  console.log("\n--- Top Posts Report ---");

  await check("Retrieve top posts with default limit 20", async () => {
    const response = await report("/top-posts");

    assert.equal(response.status, 200);
    assert.ok(Array.isArray(response.data.posts));
    assert.equal(response.data.posts.length, 20);

    assert.deepEqual(response.data.posts, await expectedTopPosts(20));
  });

  await check("Custom top posts limit is respected", async () => {
    const rows = await topPosts(5);

    assert.equal(rows.length, 5);

    assert.deepEqual(rows, await expectedTopPosts(5));
  });

  await check("Maximum top posts limit returns available records", async () => {
    const rows = await topPosts(100);
    const counts = await getCounts();

    assert.equal(rows.length, Math.min(counts.posts, 100));
  });

  await check(
    "Global top posts match independent SQL calculation",
    async () => {
      assert.deepEqual(await topPosts(), await expectedTopPosts());
    },
  );

  await check("Top posts contain correct public fields", async () => {
    const rows = await topPosts();

    const row = findPost(rows, posts.alice1);

    assert.deepEqual(row, {
      post_id: posts.alice1.post_id,
      content: posts.alice1.content,
      username: alice.username,
      like_count: 4,
    });

    for (const item of rows) {
      assert.deepEqual(
        Object.keys(item).sort(),
        ["post_id", "content", "username", "like_count"].sort(),
      );

      assert.ok(Number.isInteger(item.like_count));
      assert.ok(item.like_count >= 0);
    }
  });

  await check("Temporary post like counts are correct", async () => {
    const rows = await topPosts();

    for (const [post, count] of [
      [posts.alice1, 4],
      [posts.alice2, 2],
      [posts.bob1, 2],
      [posts.david1, 0],
    ]) {
      assert.equal(findPost(rows, post).like_count, count);
    }
  });

  await check("Posts with zero likes remain in report", async () => {
    const rows = await topPosts();

    const row = findPost(rows, posts.david1);

    assert.equal(row.like_count, 0);
    assert.equal(row.username, david.username);
  });

  await check("Posts are ordered by like count descending", async () => {
    const rows = await topPosts();

    for (let i = 1; i < rows.length; i++) {
      assert.ok(rows[i - 1].like_count >= rows[i].like_count);
    }

    const temporaryIds = Object.values(posts).map((post) => post.post_id);

    const relativeRanking = rows
      .filter((row) => temporaryIds.includes(row.post_id))
      .map((row) => row.post_id);

    assert.deepEqual(relativeRanking, [
      posts.alice1.post_id,
      posts.alice2.post_id,
      posts.bob1.post_id,
      posts.david1.post_id,
    ]);
  });

  await check("Equal like counts use post ID ascending", async () => {
    const rows = await topPosts();

    for (let i = 1; i < rows.length; i++) {
      if (rows[i - 1].like_count === rows[i].like_count) {
        assert.ok(rows[i - 1].post_id < rows[i].post_id);
      }
    }
  });

  await check("Top posts report is global, not viewer-specific", async () => {
    assert.deepEqual(await topPosts(100, alice), await topPosts(100, charlie));
  });

  await check("Zero and negative top posts limits -> 400", async () => {
    for (const limit of ["0", "-1"]) {
      const response = await report(`/top-posts?limit=${limit}`);

      assert.equal(response.status, 400);
    }
  });

  await check("Invalid and excessive top posts limits -> 400", async () => {
    for (const limit of ["abc", "1.5", "101", "2147483648"]) {
      const response = await report(`/top-posts?limit=${limit}`);

      assert.equal(response.status, 400);
    }
  });

  // ==============================================
  // 3. MOST ACTIVE USERS — 12 TESTS
  // ==============================================

  console.log("\n--- Most Active Users Report ---");

  await check("Retrieve active users with default limit 20", async () => {
    const response = await report("/active-users");

    assert.equal(response.status, 200);
    assert.ok(Array.isArray(response.data.users));
    assert.equal(response.data.users.length, 20);

    assert.deepEqual(response.data.users, await expectedActiveUsers(20));
  });

  await check("Custom active users limit is respected", async () => {
    const rows = await activeUsers(5);

    assert.equal(rows.length, 5);

    assert.deepEqual(rows, await expectedActiveUsers(5));
  });

  await check(
    "Maximum active users limit returns available records",
    async () => {
      const rows = await activeUsers(100);
      const counts = await getCounts();

      assert.equal(rows.length, Math.min(counts.users, 100));
    },
  );

  await check(
    "Global active users match independent SQL calculation",
    async () => {
      assert.deepEqual(await activeUsers(), await expectedActiveUsers());
    },
  );

  await check(
    "COUNT DISTINCT prevents JOIN multiplication for Alice",
    async () => {
      const rows = await activeUsers();

      assertActivity(findUser(rows, alice), alice, 2, 3);

      // 2 posts JOIN 3 comments produces six rows.
      // Production query must not report 6 + 6 = 12.
      assert.equal(findUser(rows, alice).activity, 5);
    },
  );

  await check("Bob has one post and two comments", async () => {
    const rows = await activeUsers();

    assertActivity(findUser(rows, bob), bob, 1, 2);
  });

  await check("Comment-only user retains all comment activity", async () => {
    const rows = await activeUsers();

    assertActivity(findUser(rows, charlie), charlie, 0, 3);
  });

  await check("Post-only user retains all post activity", async () => {
    const rows = await activeUsers();

    assertActivity(findUser(rows, david), david, 1, 0);
  });

  await check(
    "Likes do not count toward activity; zero-activity users remain",
    async () => {
      const rows = await activeUsers();

      assertActivity(findUser(rows, emma), emma, 0, 0);

      const result = await pool.query(
        `SELECT COUNT(*)::int AS count
       FROM likes
       WHERE user_id = $1`,
        [emma.id],
      );

      assert.equal(result.rows[0].count, 1);
    },
  );

  await check("Activity formula and ranking are correct", async () => {
    const rows = await activeUsers();

    for (const row of rows) {
      assert.ok(Number.isInteger(row.posts));
      assert.ok(Number.isInteger(row.comments));
      assert.ok(Number.isInteger(row.activity));

      assert.equal(row.activity, row.posts + row.comments);

      assert.deepEqual(
        Object.keys(row).sort(),
        ["user_id", "username", "posts", "comments", "activity"].sort(),
      );
    }

    for (let i = 1; i < rows.length; i++) {
      assert.ok(rows[i - 1].activity >= rows[i].activity);
    }

    const temporaryIds = Object.values(users).map((user) => user.id);

    const relativeRanking = rows
      .filter((row) => temporaryIds.includes(row.user_id))
      .map((row) => row.user_id);

    assert.deepEqual(relativeRanking, [
      alice.id,
      bob.id,
      charlie.id,
      david.id,
      emma.id,
    ]);
  });

  await check(
    "Equal activity uses username ordering and global visibility",
    async () => {
      const rows = await activeUsers();

      const bobIndex = rows.findIndex((row) => row.user_id === bob.id);

      const charlieIndex = rows.findIndex((row) => row.user_id === charlie.id);

      assert.ok(bobIndex >= 0);
      assert.ok(charlieIndex > bobIndex);

      assert.equal(rows[bobIndex].activity, 3);
      assert.equal(rows[charlieIndex].activity, 3);

      assert.deepEqual(rows, await expectedActiveUsers());

      assert.deepEqual(rows, await activeUsers(100, emma));
    },
  );

  await check("Invalid active user limits -> 400", async () => {
    for (const limit of ["0", "-1", "abc", "1.5", "101", "2147483648"]) {
      const response = await report(`/active-users?limit=${limit}`);

      assert.equal(response.status, 400);
    }
  });

  // ==============================================
  // 4. USERS WITHOUT POSTS — 8 TESTS
  // ==============================================

  console.log("\n--- Users Without Posts Report ---");

  await check("Retrieve users without posts -> 200", async () => {
    const response = await report("/users-without-posts");

    assert.equal(response.status, 200);
    assert.ok(Array.isArray(response.data.users));
  });

  await check(
    "Global no-post report matches independent LEFT JOIN calculation",
    async () => {
      assert.deepEqual(
        await usersWithoutPosts(),
        await expectedUsersWithoutPosts(),
      );
    },
  );

  await check("Comment-only user is included", async () => {
    const rows = await usersWithoutPosts();

    assert.deepEqual(findUser(rows, charlie), {
      user_id: charlie.id,
      username: charlie.username,
    });
  });

  await check("Zero-activity user with likes is included", async () => {
    const rows = await usersWithoutPosts();

    assert.deepEqual(findUser(rows, emma), {
      user_id: emma.id,
      username: emma.username,
    });
  });

  await check("Users with posts are excluded", async () => {
    const rows = await usersWithoutPosts();

    for (const user of [alice, bob, david]) {
      assert.ok(!rows.some((row) => row.user_id === user.id));
    }
  });

  await check("Users without posts are ordered by username", async () => {
    const rows = await usersWithoutPosts();

    assert.deepEqual(rows, await expectedUsersWithoutPosts());

    const charlieIndex = rows.findIndex((row) => row.user_id === charlie.id);

    const emmaIndex = rows.findIndex((row) => row.user_id === emma.id);

    assert.ok(charlieIndex >= 0);
    assert.ok(emmaIndex > charlieIndex);
  });

  await check(
    "No-post report contains only public identity fields",
    async () => {
      const rows = await usersWithoutPosts();

      for (const row of rows) {
        assert.deepEqual(Object.keys(row).sort(), ["user_id", "username"]);

        assert.ok(Number.isSafeInteger(row.user_id));
        assert.equal(typeof row.username, "string");
      }

      assert.equal(new Set(rows.map((row) => row.user_id)).size, rows.length);
    },
  );

  await check(
    "No-post report is global and ignores spoofed viewer identity",
    async () => {
      const expected = await usersWithoutPosts(alice);

      assert.deepEqual(await usersWithoutPosts(emma), expected);

      const response = await report(
        `/users-without-posts?user_id=${alice.id}&userId=${alice.id}`,
        bob,
      );

      assert.equal(response.status, 200);
      assert.deepEqual(response.data.users, expected);
    },
  );

  // ==============================================
  // 5. CROSS-MODULE CONSISTENCY — 4 TESTS
  // ==============================================

  console.log("\n--- Cross-module Consistency ---");

  let emmaPost;

  await check("Like API immediately updates top posts report", async () => {
    const liked = await request(
      "POST",
      `/api/likes/${posts.david1.post_id}`,
      undefined,
      emma.token,
    );

    assert.equal(liked.status, 201);

    const rows = await topPosts();

    assert.equal(findPost(rows, posts.david1).like_count, 1);

    assert.deepEqual(rows, await expectedTopPosts());

    const active = await activeUsers();

    assertActivity(findUser(active, emma), emma, 0, 0);
  });

  await check("Post creation updates all three reports", async () => {
    const created = await request(
      "POST",
      "/api/posts",
      {
        content: `Emma first report post ${suffix}`,
      },
      emma.token,
    );

    assert.equal(created.status, 201);

    emmaPost = created.data.post;

    const rankedPosts = await topPosts();

    assert.deepEqual(findPost(rankedPosts, emmaPost), {
      post_id: emmaPost.post_id,
      content: emmaPost.content,
      username: emma.username,
      like_count: 0,
    });

    const active = await activeUsers();

    assertActivity(findUser(active, emma), emma, 1, 0);

    const noPosts = await usersWithoutPosts();

    assert.ok(!noPosts.some((row) => row.user_id === emma.id));

    assert.deepEqual(noPosts, await expectedUsersWithoutPosts());
  });

  await check(
    "Comment creation updates activity without changing post ownership",
    async () => {
      assert.ok(emmaPost);

      const created = await request(
        "POST",
        "/api/comments",
        {
          post_id: emmaPost.post_id,
          content: "Charlie cross-module comment",
        },
        charlie.token,
      );

      assert.equal(created.status, 201);

      const active = await activeUsers();

      assertActivity(findUser(active, charlie), charlie, 0, 4);

      assertActivity(findUser(active, emma), emma, 1, 0);

      const noPosts = await usersWithoutPosts();

      assert.deepEqual(findUser(noPosts, charlie), {
        user_id: charlie.id,
        username: charlie.username,
      });

      assert.deepEqual(active, await expectedActiveUsers());
    },
  );

  await check(
    "Post deletion and cascade update all three reports",
    async () => {
      assert.ok(emmaPost);

      const removed = await request(
        "DELETE",
        `/api/posts/${emmaPost.post_id}`,
        undefined,
        emma.token,
      );

      assert.equal(removed.status, 200);

      const rankedPosts = await topPosts();

      assert.ok(!rankedPosts.some((row) => row.post_id === emmaPost.post_id));

      const active = await activeUsers();

      // Emma's only post was deleted.
      assertActivity(findUser(active, emma), emma, 0, 0);

      // Charlie's fourth comment is cascade-deleted.
      assertActivity(findUser(active, charlie), charlie, 0, 3);

      const noPosts = await usersWithoutPosts();

      assert.deepEqual(findUser(noPosts, emma), {
        user_id: emma.id,
        username: emma.username,
      });

      assert.deepEqual(rankedPosts, await expectedTopPosts());

      assert.deepEqual(active, await expectedActiveUsers());

      assert.deepEqual(noPosts, await expectedUsersWithoutPosts());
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
    console.log("\n=== REPORT API INTEGRATION TESTS ===\n");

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
    console.log("\nALL REPORT API TESTS PASSED");
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
