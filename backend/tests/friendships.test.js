"use strict";

require("dotenv").config();

const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const pool = require("../db");

const BASE_URL = process.env.AUTH_TEST_BASE_URL || "http://localhost:5000";

const TEST_DB = "social_media_test";
const suffix = crypto.randomBytes(6).toString("hex");

const names = [
  "alice",
  "bob",
  "charlie",
  "david",
  "emma",
  "frank",
  "grace",
  "henry",
];

const accounts = Object.fromEntries(
  names.map((name) => [
    name,
    {
      username: `f_${name}_${suffix}`,
      email: `f_${name}_${suffix}@example.com`,
      password: "DemoPass123!",
    },
  ]),
);

const users = {};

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

async function get(path, user) {
  return request("GET", `/api/friendships${path}`, undefined, user.token);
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

function assertPublicUsers(rows) {
  assert.ok(Array.isArray(rows));

  for (const row of rows) {
    assert.ok(Number.isSafeInteger(row.user_id));
    assert.ok(typeof row.username === "string");

    assert.ok(!("email" in row));
    assert.ok(!("password" in row));
    assert.ok(!("password_hash" in row));
  }
}

async function getRelationship(first, second) {
  const result = await pool.query(
    `SELECT requester_id, receiver_id, status
     FROM friendships
     WHERE (requester_id = $1 AND receiver_id = $2)
        OR (requester_id = $2 AND receiver_id = $1)`,
    [first.id, second.id],
  );

  assert.ok(result.rowCount <= 1);

  return result.rows[0] || null;
}

async function getFriendNotifications(user) {
  const result = await pool.query(
    `SELECT notification_id, user_id, type,
            message, is_read
     FROM notifications
     WHERE user_id = $1
       AND type IN ('friend_request', 'friend_accepted')
     ORDER BY notification_id`,
    [user.id],
  );

  return result.rows;
}

// ------------------------------------------------
// SETUP AND CLEANUP
// ------------------------------------------------

async function setup() {
  for (const name of names) {
    users[name] = await registerAccount(accounts[name]);
  }

  console.log(
    "Temporary users:",
    Object.fromEntries(names.map((name) => [name, users[name].id])),
  );

  const { alice, bob, charlie, david, emma, frank, grace } = users;

  const relationships = [
    [alice, bob, "accepted"],
    [charlie, alice, "accepted"],
    [bob, david, "accepted"],
    [charlie, david, "accepted"],
    [charlie, emma, "accepted"],
    [bob, frank, "accepted"],
    [charlie, grace, "accepted"],
    [alice, frank, "pending"],
    [grace, alice, "declined"],
  ];

  // Direct SQL inserts establish the initial
  // friendship network without notifications.
  for (const [requester, receiver, status] of relationships) {
    await pool.query(
      `INSERT INTO friendships
         (requester_id, receiver_id, status)
       VALUES ($1, $2, $3)`,
      [requester.id, receiver.id, status],
    );
  }

  console.log("Initial friendship records:", relationships.length);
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
  const { alice, bob, charlie, david, emma, frank, grace, henry } = users;

  // ==============================================
  // 1. AUTHENTICATION — 6 TESTS
  // ==============================================

  console.log("\n--- Authentication ---");

  const protectedPaths = [
    "",
    "/incoming",
    "/outgoing",
    "/suggestions",
    `/status/${bob.id}`,
  ];

  for (const path of protectedPaths) {
    await check(`GET /api/friendships${path} without JWT -> 401`, async () => {
      const response = await request("GET", `/api/friendships${path}`);

      assert.equal(response.status, 401);
    });
  }

  await check("Invalid JWT -> 401", async () => {
    const response = await request(
      "GET",
      "/api/friendships",
      undefined,
      "invalid.token",
    );

    assert.equal(response.status, 401);
  });

  // ==============================================
  // 2. FRIEND LIST — 6 TESTS
  // ==============================================

  console.log("\n--- Friend List ---");

  await check("Retrieve friend list -> 200", async () => {
    const response = await get("", alice);

    assert.equal(response.status, 200);
    assert.ok(Array.isArray(response.data.friends));
    assert.equal(response.data.friends.length, 2);
  });

  await check(
    "Friend list includes accepted relationships in both directions",
    async () => {
      const response = await get("", alice);

      assert.equal(response.status, 200);

      assert.deepEqual(
        response.data.friends
          .map((friend) => friend.user_id)
          .sort((a, b) => a - b),
        [bob.id, charlie.id].sort((a, b) => a - b),
      );
    },
  );

  await check(
    "Friend list excludes pending and declined relationships",
    async () => {
      const response = await get("", alice);

      assert.equal(response.status, 200);

      const ids = response.data.friends.map((friend) => friend.user_id);

      assert.ok(!ids.includes(frank.id));
      assert.ok(!ids.includes(grace.id));
    },
  );

  await check("Friend list is ordered by username", async () => {
    const response = await get("", alice);

    assert.equal(response.status, 200);

    assert.deepEqual(
      response.data.friends.map((friend) => friend.username),
      [bob.username, charlie.username],
    );
  });

  await check(
    "Friend list contains public fields without credentials",
    async () => {
      const response = await get("", alice);

      assert.equal(response.status, 200);

      assertPublicUsers(response.data.friends);

      for (const friend of response.data.friends) {
        assert.ok(typeof friend.bio === "string");
        assert.ok(friend.friends_since);
      }
    },
  );

  await check("User without accepted friends returns empty array", async () => {
    const response = await get("", henry);

    assert.equal(response.status, 200);
    assert.deepEqual(response.data.friends, []);
  });

  // ==============================================
  // 3. INCOMING REQUESTS — 5 TESTS
  // ==============================================

  console.log("\n--- Incoming Requests ---");

  await check("Retrieve incoming requests -> 200", async () => {
    const response = await get("/incoming", frank);

    assert.equal(response.status, 200);
    assert.ok(Array.isArray(response.data.requests));
    assert.equal(response.data.requests.length, 1);
  });

  await check("Incoming request identifies the requester", async () => {
    const response = await get("/incoming", frank);

    assert.equal(response.status, 200);

    const incoming = response.data.requests[0];

    assert.equal(incoming.user_id, alice.id);
    assert.equal(incoming.username, alice.username);
    assert.ok(incoming.requested_at);
  });

  await check("Incoming requests exclude outgoing requests", async () => {
    const response = await get("/incoming", alice);

    assert.equal(response.status, 200);
    assert.deepEqual(response.data.requests, []);
  });

  await check(
    "Incoming requests exclude accepted and declined relationships",
    async () => {
      const response = await get("/incoming", alice);

      assert.equal(response.status, 200);

      const ids = response.data.requests.map((item) => item.user_id);

      assert.ok(!ids.includes(charlie.id));
      assert.ok(!ids.includes(grace.id));
    },
  );

  await check("Incoming requests do not expose credentials", async () => {
    const response = await get("/incoming", frank);

    assert.equal(response.status, 200);

    assertPublicUsers(response.data.requests);
  });

  // ==============================================
  // 4. OUTGOING REQUESTS — 5 TESTS
  // ==============================================

  console.log("\n--- Outgoing Requests ---");

  await check("Retrieve outgoing requests -> 200", async () => {
    const response = await get("/outgoing", alice);

    assert.equal(response.status, 200);
    assert.ok(Array.isArray(response.data.requests));
    assert.equal(response.data.requests.length, 1);
  });

  await check("Outgoing request identifies the receiver", async () => {
    const response = await get("/outgoing", alice);

    assert.equal(response.status, 200);

    const outgoing = response.data.requests[0];

    assert.equal(outgoing.user_id, frank.id);
    assert.equal(outgoing.username, frank.username);
    assert.ok(outgoing.requested_at);
  });

  await check("Outgoing requests exclude incoming requests", async () => {
    const response = await get("/outgoing", frank);

    assert.equal(response.status, 200);
    assert.deepEqual(response.data.requests, []);
  });

  await check(
    "Outgoing requests exclude accepted and declined relationships",
    async () => {
      const aliceView = await get("/outgoing", alice);
      const graceView = await get("/outgoing", grace);

      assert.equal(aliceView.status, 200);
      assert.equal(graceView.status, 200);

      assert.deepEqual(
        aliceView.data.requests.map((item) => item.user_id),
        [frank.id],
      );

      assert.deepEqual(graceView.data.requests, []);
    },
  );

  await check("Outgoing requests do not expose credentials", async () => {
    const response = await get("/outgoing", alice);

    assert.equal(response.status, 200);

    assertPublicUsers(response.data.requests);
  });

  // ==============================================
  // 5. RELATIONSHIP STATUS — 10 TESTS
  // ==============================================

  console.log("\n--- Relationship Status ---");

  const statusCases = [
    {
      name: "Accepted relationship from requester perspective",
      viewer: alice,
      target: bob,
      requester: alice,
      receiver: bob,
      status: "accepted",
      direction: "outgoing",
    },
    {
      name: "Accepted relationship from receiver perspective",
      viewer: alice,
      target: charlie,
      requester: charlie,
      receiver: alice,
      status: "accepted",
      direction: "incoming",
    },
    {
      name: "Pending outgoing relationship",
      viewer: alice,
      target: frank,
      requester: alice,
      receiver: frank,
      status: "pending",
      direction: "outgoing",
    },
    {
      name: "Pending incoming relationship",
      viewer: frank,
      target: alice,
      requester: alice,
      receiver: frank,
      status: "pending",
      direction: "incoming",
    },
    {
      name: "Declined relationship",
      viewer: alice,
      target: grace,
      requester: grace,
      receiver: alice,
      status: "declined",
      direction: "incoming",
    },
  ];

  for (const item of statusCases) {
    await check(item.name, async () => {
      const response = await get(`/status/${item.target.id}`, item.viewer);

      assert.equal(response.status, 200);

      assert.deepEqual(response.data.relationship, {
        requester_id: item.requester.id,
        receiver_id: item.receiver.id,
        status: item.status,
        direction: item.direction,
      });
    });
  }

  await check("No relationship returns null", async () => {
    const response = await get(`/status/${henry.id}`, alice);

    assert.equal(response.status, 200);
    assert.equal(response.data.relationship, null);

    assert.equal(await getRelationship(alice, henry), null);
  });

  await check("Self-relationship status -> 400", async () => {
    const response = await get(`/status/${alice.id}`, alice);

    assert.equal(response.status, 400);
  });

  await check("Nonexistent target user -> 404", async () => {
    const response = await get("/status/2147483647", alice);

    assert.equal(response.status, 404);
  });

  await check("Invalid target user ID -> 400", async () => {
    const response = await get("/status/abc", alice);

    assert.equal(response.status, 400);
  });

  await check("Overflowing target user ID -> 400", async () => {
    const response = await get("/status/2147483648", alice);

    assert.equal(response.status, 400);
  });

  // ==============================================
  // 6. MUTUAL FRIEND SUGGESTIONS — 8 TESTS
  // ==============================================

  console.log("\n--- Mutual Friend Suggestions ---");

  await check("Retrieve friend suggestions -> 200", async () => {
    const response = await get("/suggestions", alice);

    assert.equal(response.status, 200);
    assert.ok(Array.isArray(response.data.suggestions));
    assert.equal(response.data.suggestions.length, 2);
  });

  await check("Suggestions correctly count mutual friends", async () => {
    const response = await get("/suggestions", alice);

    assert.equal(response.status, 200);

    const counts = Object.fromEntries(
      response.data.suggestions.map((item) => [
        item.user_id,
        item.mutual_friends,
      ]),
    );

    assert.deepEqual(counts, {
      [david.id]: 2,
      [emma.id]: 1,
    });
  });

  await check(
    "Suggestions rank users by mutual friends descending",
    async () => {
      const response = await get("/suggestions", alice);

      assert.equal(response.status, 200);

      assert.deepEqual(
        response.data.suggestions.map((item) => item.user_id),
        [david.id, emma.id],
      );
    },
  );

  await check(
    "Suggestions exclude self and existing accepted friends",
    async () => {
      const response = await get("/suggestions", alice);

      assert.equal(response.status, 200);

      const ids = response.data.suggestions.map((item) => item.user_id);

      for (const user of [alice, bob, charlie]) {
        assert.ok(!ids.includes(user.id));
      }
    },
  );

  await check(
    "Suggestions exclude pending, declined and unrelated users",
    async () => {
      const response = await get("/suggestions", alice);

      assert.equal(response.status, 200);

      const ids = response.data.suggestions.map((item) => item.user_id);

      for (const user of [frank, grace, henry]) {
        assert.ok(!ids.includes(user.id));
      }
    },
  );

  await check("Suggestions respect limit and ranking", async () => {
    const response = await get("/suggestions?limit=1", alice);

    assert.equal(response.status, 200);

    assert.equal(response.data.suggestions.length, 1);

    assert.equal(response.data.suggestions[0].user_id, david.id);

    assert.equal(response.data.suggestions[0].mutual_friends, 2);

    assertPublicUsers(response.data.suggestions);
  });

  await check("Invalid suggestion limits -> 400", async () => {
    for (const limit of ["0", "-1", "101", "abc"]) {
      const response = await get(`/suggestions?limit=${limit}`, alice);

      assert.equal(response.status, 400);
    }
  });

  await check("User without friends receives no suggestions", async () => {
    const response = await get("/suggestions", henry);

    assert.equal(response.status, 200);
    assert.deepEqual(response.data.suggestions, []);
  });
}

async function runWriteTests() {
  const { alice, bob, charlie, david, emma, frank, grace, henry } = users;

  // Helper for authenticated friendship operations.
  async function write(method, path, user, body) {
    return request(method, `/api/friendships${path}`, body, user.token);
  }

  // Verify that a rejected operation changes no records.
  async function expectRejected(method, path, user, status, body) {
    const before = await getCounts();

    const response = await write(method, path, user, body);

    assert.equal(response.status, status);
    assert.deepEqual(await getCounts(), before);
  }

  function expectedRelationship(requester, receiver, status) {
    return {
      requester_id: requester.id,
      receiver_id: receiver.id,
      status,
    };
  }

  function assertNotification(notification, user, type, message) {
    assert.ok(notification);
    assert.equal(notification.user_id, user.id);
    assert.equal(notification.type, type);
    assert.equal(notification.message, message);
    assert.equal(notification.is_read, false);
  }

  // ==============================================
  // 7. WRITE AUTHENTICATION — 4 TESTS
  // ==============================================

  console.log("\n--- Write Authentication ---");

  const protectedWrites = [
    ["POST", `/${henry.id}`],
    ["PATCH", `/${henry.id}/accept`],
    ["PATCH", `/${henry.id}/decline`],
    ["DELETE", `/${henry.id}`],
  ];

  for (const [method, path] of protectedWrites) {
    await check(`${method} ${path} without JWT -> 401`, async () => {
      const before = await getCounts();

      const response = await request(method, `/api/friendships${path}`);

      assert.equal(response.status, 401);
      assert.deepEqual(await getCounts(), before);
    });
  }

  // ==============================================
  // 8. SEND FRIEND REQUEST — 12 TESTS
  // ==============================================

  console.log("\n--- Send Friend Request ---");

  const invalidSendCases = [
    ["Invalid user ID", "abc", 400],
    ["Zero user ID", "0", 400],
    ["Overflowing user ID", "2147483648", 400],
    ["Self friend request", alice.id, 400],
    ["Nonexistent target user", "2147483647", 404],
  ];

  for (const [name, id, status] of invalidSendCases) {
    await check(`${name} -> ${status}`, async () => {
      await expectRejected("POST", `/${id}`, alice, status);
    });
  }

  await check("Send friend request -> 201", async () => {
    const response = await write("POST", `/${henry.id}`, alice);

    assert.equal(response.status, 201);

    assert.equal(response.data.message, "Friend request sent successfully");

    const relationship = response.data.relationship;

    assert.equal(relationship.requester_id, alice.id);
    assert.equal(relationship.receiver_id, henry.id);
    assert.equal(relationship.status, "pending");
    assert.ok(relationship.requested_at);
  });

  await check("Request persists and notifies only receiver", async () => {
    assert.deepEqual(
      await getRelationship(alice, henry),
      expectedRelationship(alice, henry, "pending"),
    );

    const notifications = await getFriendNotifications(henry);

    assert.equal(notifications.length, 1);

    assertNotification(
      notifications[0],
      henry,
      "friend_request",
      `${alice.username} sent you a friend request`,
    );

    assert.deepEqual(await getFriendNotifications(alice), []);

    assert.deepEqual(await getFriendNotifications(bob), []);
  });

  await check("Duplicate pending request -> 409", async () => {
    const before = await getFriendNotifications(henry);

    await expectRejected("POST", `/${henry.id}`, alice, 409);

    assert.deepEqual(await getFriendNotifications(henry), before);

    assert.deepEqual(
      await getRelationship(alice, henry),
      expectedRelationship(alice, henry, "pending"),
    );
  });

  await check("Reverse duplicate request -> 409", async () => {
    await expectRejected("POST", `/${alice.id}`, henry, 409);

    assert.deepEqual(
      await getRelationship(alice, henry),
      expectedRelationship(alice, henry, "pending"),
    );

    assert.deepEqual(await getFriendNotifications(alice), []);
  });

  await check("Request to existing friend -> 409", async () => {
    await expectRejected("POST", `/${bob.id}`, alice, 409);

    assert.deepEqual(
      await getRelationship(alice, bob),
      expectedRelationship(alice, bob, "accepted"),
    );
  });

  await check(
    "Request with existing declined relationship -> 409",
    async () => {
      await expectRejected("POST", `/${grace.id}`, alice, 409);

      assert.deepEqual(
        await getRelationship(alice, grace),
        expectedRelationship(grace, alice, "declined"),
      );
    },
  );

  await check("Client cannot spoof requester identity or status", async () => {
    const response = await write("POST", `/${emma.id}`, henry, {
      requester_id: bob.id,
      receiver_id: bob.id,
      user_id: bob.id,
      userId: bob.id,
      status: "accepted",
    });

    assert.equal(response.status, 201);

    assert.deepEqual(
      await getRelationship(henry, emma),
      expectedRelationship(henry, emma, "pending"),
    );

    assert.equal(await getRelationship(bob, emma), null);

    const notifications = await getFriendNotifications(emma);

    assert.equal(notifications.length, 1);

    assertNotification(
      notifications[0],
      emma,
      "friend_request",
      `${henry.username} sent you a friend request`,
    );
  });

  // ==============================================
  // 9. ACCEPT FRIEND REQUEST — 10 TESTS
  // ==============================================

  console.log("\n--- Accept Friend Request ---");

  const invalidAcceptCases = [
    ["Invalid requester ID", "abc", 400],
    ["Overflowing requester ID", "2147483648", 400],
    ["Self accept", henry.id, 400],
    ["Nonexistent incoming request", "2147483647", 404],
  ];

  for (const [name, id, status] of invalidAcceptCases) {
    await check(`${name} -> ${status}`, async () => {
      await expectRejected("PATCH", `/${id}/accept`, henry, status);
    });
  }

  await check("Requester cannot accept own request", async () => {
    await expectRejected("PATCH", `/${henry.id}/accept`, alice, 404);

    assert.deepEqual(
      await getRelationship(alice, henry),
      expectedRelationship(alice, henry, "pending"),
    );
  });

  await check(
    "Unrelated user cannot accept by spoofing receiver ID",
    async () => {
      await expectRejected("PATCH", `/${alice.id}/accept`, david, 404, {
        receiver_id: henry.id,
        requester_id: alice.id,
        userId: henry.id,
      });

      assert.deepEqual(
        await getRelationship(alice, henry),
        expectedRelationship(alice, henry, "pending"),
      );
    },
  );

  await check("Receiver accepts pending request -> 200", async () => {
    const response = await write("PATCH", `/${alice.id}/accept`, henry);

    assert.equal(response.status, 200);

    assert.equal(response.data.message, "Friend request accepted successfully");

    assert.deepEqual(
      response.data.relationship,
      expectedRelationship(alice, henry, "accepted"),
    );
  });

  await check("Accepted relationship persists in database", async () => {
    assert.deepEqual(
      await getRelationship(alice, henry),
      expectedRelationship(alice, henry, "accepted"),
    );
  });

  await check("Acceptance notifies original requester", async () => {
    const notifications = await getFriendNotifications(alice);

    assert.equal(notifications.length, 1);

    assertNotification(
      notifications[0],
      alice,
      "friend_accepted",
      `${henry.username} accepted your friend request`,
    );

    const receiverNotifications = await getFriendNotifications(henry);

    assert.equal(receiverNotifications.length, 1);
    assert.equal(receiverNotifications[0].type, "friend_request");
  });

  await check(
    "Repeated acceptance -> 404 without duplicate notification",
    async () => {
      const before = await getFriendNotifications(alice);

      await expectRejected("PATCH", `/${alice.id}/accept`, henry, 404);

      assert.deepEqual(await getFriendNotifications(alice), before);

      assert.deepEqual(
        await getRelationship(alice, henry),
        expectedRelationship(alice, henry, "accepted"),
      );
    },
  );

  // ==============================================
  // 10. DECLINE FRIEND REQUEST — 10 TESTS
  // ==============================================

  console.log("\n--- Decline Friend Request ---");

  const invalidDeclineCases = [
    ["Invalid decline requester ID", "abc", 400],
    ["Overflowing decline requester ID", "2147483648", 400],
    ["Self decline", frank.id, 400],
    ["Nonexistent decline request", "2147483647", 404],
  ];

  for (const [name, id, status] of invalidDeclineCases) {
    await check(`${name} -> ${status}`, async () => {
      await expectRejected("PATCH", `/${id}/decline`, frank, status);
    });
  }

  await check("Requester cannot decline own outgoing request", async () => {
    await expectRejected("PATCH", `/${frank.id}/decline`, alice, 404);

    assert.deepEqual(
      await getRelationship(alice, frank),
      expectedRelationship(alice, frank, "pending"),
    );
  });

  await check(
    "Unrelated user cannot decline another user's request",
    async () => {
      await expectRejected("PATCH", `/${alice.id}/decline`, david, 404, {
        receiver_id: frank.id,
        userId: frank.id,
      });

      assert.deepEqual(
        await getRelationship(alice, frank),
        expectedRelationship(alice, frank, "pending"),
      );
    },
  );

  let notificationsBeforeDecline;

  await check("Receiver declines pending request -> 200", async () => {
    notificationsBeforeDecline = await getFriendNotifications(alice);

    const response = await write("PATCH", `/${alice.id}/decline`, frank);

    assert.equal(response.status, 200);

    assert.equal(response.data.message, "Friend request declined successfully");

    assert.deepEqual(
      response.data.relationship,
      expectedRelationship(alice, frank, "declined"),
    );
  });

  await check("Decline persists without creating notifications", async () => {
    assert.deepEqual(
      await getRelationship(alice, frank),
      expectedRelationship(alice, frank, "declined"),
    );

    assert.deepEqual(
      await getFriendNotifications(alice),
      notificationsBeforeDecline,
    );

    assert.deepEqual(await getFriendNotifications(frank), []);
  });

  await check("Repeated decline -> 404", async () => {
    await expectRejected("PATCH", `/${alice.id}/decline`, frank, 404);

    assert.deepEqual(
      await getRelationship(alice, frank),
      expectedRelationship(alice, frank, "declined"),
    );
  });

  await check("Declined request cannot be accepted directly", async () => {
    await expectRejected("PATCH", `/${alice.id}/accept`, frank, 404);

    assert.deepEqual(
      await getRelationship(alice, frank),
      expectedRelationship(alice, frank, "declined"),
    );
  });

  // ==============================================
  // 11. REMOVE RELATIONSHIP — 10 TESTS
  // ==============================================

  console.log("\n--- Remove Relationship ---");

  const invalidRemoveCases = [
    ["Invalid remove user ID", "abc", 400],
    ["Zero remove user ID", "0", 400],
    ["Overflowing remove user ID", "2147483648", 400],
    ["Self relationship removal", alice.id, 400],
    ["Nonexistent relationship", "2147483647", 404],
  ];

  for (const [name, id, status] of invalidRemoveCases) {
    await check(`${name} -> ${status}`, async () => {
      await expectRejected("DELETE", `/${id}`, alice, status);
    });
  }

  await check(
    "Unrelated user cannot remove relationship by spoofing identity",
    async () => {
      await expectRejected("DELETE", `/${alice.id}`, david, 404, {
        requester_id: henry.id,
        receiver_id: alice.id,
        user_id: henry.id,
        userId: henry.id,
      });

      assert.deepEqual(
        await getRelationship(alice, henry),
        expectedRelationship(alice, henry, "accepted"),
      );
    },
  );

  await check("Requester can cancel outgoing pending request", async () => {
    const before = await getFriendNotifications(emma);

    const response = await write("DELETE", `/${emma.id}`, henry);

    assert.equal(response.status, 200);

    assert.deepEqual(response.data, {
      message: "Friendship removed successfully",
      relationship: null,
    });

    assert.equal(await getRelationship(henry, emma), null);

    assert.deepEqual(await getFriendNotifications(emma), before);
  });

  await check("Receiver can remove accepted friendship", async () => {
    const beforeAlice = await getFriendNotifications(alice);

    const beforeHenry = await getFriendNotifications(henry);

    const response = await write("DELETE", `/${alice.id}`, henry);

    assert.equal(response.status, 200);
    assert.equal(response.data.relationship, null);

    assert.equal(await getRelationship(alice, henry), null);

    assert.deepEqual(await getFriendNotifications(alice), beforeAlice);

    assert.deepEqual(await getFriendNotifications(henry), beforeHenry);
  });

  await check("Requester can clear declined relationship", async () => {
    const before = await getFriendNotifications(alice);

    const response = await write("DELETE", `/${frank.id}`, alice);

    assert.equal(response.status, 200);
    assert.equal(response.data.relationship, null);

    assert.equal(await getRelationship(alice, frank), null);

    assert.deepEqual(await getFriendNotifications(alice), before);
  });

  await check("Repeated relationship removal -> 404", async () => {
    await expectRejected("DELETE", `/${frank.id}`, alice, 404);

    assert.equal(await getRelationship(alice, frank), null);
  });

  // ==============================================
  // 12. CROSS-MODULE CONSISTENCY — 4 TESTS
  // ==============================================

  console.log("\n--- Cross-module Consistency ---");

  await check(
    "Cleared relationship restores eligible friend suggestion",
    async () => {
      const status = await get(`/status/${frank.id}`, alice);

      assert.equal(status.status, 200);
      assert.equal(status.data.relationship, null);

      const suggestions = await get("/suggestions", alice);

      assert.equal(suggestions.status, 200);

      const frankSuggestion = suggestions.data.suggestions.find(
        (item) => item.user_id === frank.id,
      );

      assert.ok(frankSuggestion);

      assert.equal(frankSuggestion.mutual_friends, 1);

      // Grace still has a declined relationship.
      assert.ok(
        !suggestions.data.suggestions.some((item) => item.user_id === grace.id),
      );

      const tiedSuggestions = suggestions.data.suggestions.filter(
        (item) => item.mutual_friends === 1,
      );

      assert.deepEqual(
        tiedSuggestions.map((item) => item.user_id),
        [emma.id, frank.id],
      );
    },
  );

  await check(
    "New request after clearing declined relationship is allowed",
    async () => {
      const before = await getFriendNotifications(frank);

      const response = await write("POST", `/${frank.id}`, alice);

      assert.equal(response.status, 201);

      assert.deepEqual(
        await getRelationship(alice, frank),
        expectedRelationship(alice, frank, "pending"),
      );

      const incoming = await get("/incoming", frank);
      const outgoing = await get("/outgoing", alice);

      assert.equal(incoming.status, 200);
      assert.equal(outgoing.status, 200);

      assert.deepEqual(
        incoming.data.requests.map((item) => item.user_id),
        [alice.id],
      );

      assert.deepEqual(
        outgoing.data.requests.map((item) => item.user_id),
        [frank.id],
      );

      const suggestions = await get("/suggestions", alice);

      assert.equal(suggestions.status, 200);

      assert.ok(
        !suggestions.data.suggestions.some((item) => item.user_id === frank.id),
      );

      const after = await getFriendNotifications(frank);

      assert.equal(after.length, before.length + 1);

      assertNotification(
        after.at(-1),
        frank,
        "friend_request",
        `${alice.username} sent you a friend request`,
      );
    },
  );

  await check(
    "Accepting request updates both users' friendship views",
    async () => {
      const before = await getFriendNotifications(alice);

      const response = await write("PATCH", `/${alice.id}/accept`, frank);

      assert.equal(response.status, 200);

      const aliceStatus = await get(`/status/${frank.id}`, alice);

      const frankStatus = await get(`/status/${alice.id}`, frank);

      assert.equal(aliceStatus.status, 200);
      assert.equal(frankStatus.status, 200);

      assert.deepEqual(aliceStatus.data.relationship, {
        ...expectedRelationship(alice, frank, "accepted"),
        direction: "outgoing",
      });

      assert.deepEqual(frankStatus.data.relationship, {
        ...expectedRelationship(alice, frank, "accepted"),
        direction: "incoming",
      });

      const aliceFriends = await get("", alice);
      const frankFriends = await get("", frank);

      assert.equal(aliceFriends.status, 200);
      assert.equal(frankFriends.status, 200);

      assert.deepEqual(
        aliceFriends.data.friends.map((item) => item.user_id),
        [bob.id, charlie.id, frank.id],
      );

      assert.deepEqual(
        frankFriends.data.friends.map((item) => item.user_id),
        [alice.id, bob.id],
      );

      const incoming = await get("/incoming", frank);
      const outgoing = await get("/outgoing", alice);

      assert.equal(incoming.status, 200);
      assert.equal(outgoing.status, 200);

      assert.deepEqual(incoming.data.requests, []);
      assert.deepEqual(outgoing.data.requests, []);

      const after = await getFriendNotifications(alice);

      assert.equal(after.length, before.length + 1);

      assertNotification(
        after.at(-1),
        alice,
        "friend_accepted",
        `${frank.username} accepted your friend request`,
      );
    },
  );

  await check("User profile friend_count matches Friendship API", async () => {
    const aliceProfile = await request(
      "GET",
      `/api/users/${alice.id}`,
      undefined,
      frank.token,
    );

    const frankProfile = await request(
      "GET",
      `/api/users/${frank.id}`,
      undefined,
      alice.token,
    );

    const aliceFriends = await get("", alice);
    const frankFriends = await get("", frank);

    assert.equal(aliceProfile.status, 200);
    assert.equal(frankProfile.status, 200);
    assert.equal(aliceFriends.status, 200);
    assert.equal(frankFriends.status, 200);

    assert.equal(Number(aliceProfile.data.user.friend_count), 3);

    assert.equal(Number(frankProfile.data.user.friend_count), 2);

    assert.equal(
      Number(aliceProfile.data.user.friend_count),
      aliceFriends.data.friends.length,
    );

    assert.equal(
      Number(frankProfile.data.user.friend_count),
      frankFriends.data.friends.length,
    );

    // Accepted relationships cannot be declined.
    await expectRejected("PATCH", `/${alice.id}/decline`, frank, 404);

    assert.deepEqual(
      await getRelationship(alice, frank),
      expectedRelationship(alice, frank, "accepted"),
    );
  });
}

// ------------------------------------------------
// MAIN
// ------------------------------------------------

async function main() {
  let executionError = null;
  let cleanupError = null;
  let countsRestored = false;

  try {
    console.log("\n=== FRIENDSHIP API INTEGRATION TESTS ===\n");

    await verifyEnvironment();

    environmentVerified = true;

    baseline = await getCounts();

    console.log("Before tests:", baseline);

    await setup();
    await runTests();
    await runWriteTests();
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

  if (executionError || cleanupError || failed > 0 || passed !== 90) {
    process.exitCode = 1;
  } else {
    console.log("\nALL FRIENDSHIP API TESTS PASSED");
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
