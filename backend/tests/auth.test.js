"use strict";

require("dotenv").config();

const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const pool = require("../db");

const BASE_URL = process.env.AUTH_TEST_BASE_URL || `http://localhost:${process.env.PORT || 5000}`;

const TEST_DB = "social_media_test";

const TABLES = [
  "users",
  "posts",
  "comments",
  "likes",
  "friendships",
  "notifications",
];

const suffix = crypto.randomBytes(6).toString("hex");

const account = {
  username: `auth_${suffix}`,
  email: `auth_${suffix}@example.com`,
  password: "DemoPass123!",
  bio: "Automated authentication test",
};

const deletedAccount = {
  username: `del_${suffix}`,
  email: `del_${suffix}@example.com`,
  password: "DeleteTest123!",
};

const boundaryAccount = {
  username: `boundary_${suffix}`,
  email: `boundary_${suffix}@example.com`,
  password: "A".repeat(70) + "é",
};

const testUsernames = [
  account.username,
  deletedAccount.username,
  boundaryAccount.username,
];

let passed = 0;
let failed = 0;
let primaryUserId;
let primaryToken;
let registrationUser;
let initialCounts;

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
  const counts = {};

  for (const table of TABLES) {
    const result = await pool.query(`SELECT COUNT(*) AS total FROM ${table}`);

    counts[table] = Number(result.rows[0].total);
  }

  return counts;
}

async function verifyEnvironment() {
  const result = await pool.query(
    "SELECT current_database() AS db, current_user AS db_user",
  );

  const connection = result.rows[0];

  console.log("Connected:", connection);

  assert.equal(
    connection.db,
    TEST_DB,
    "Refusing to run tests outside social_media_test",
  );

  assert.ok(
    process.env.JWT_SECRET && process.env.JWT_SECRET.length >= 32,
    "JWT_SECRET must be configured",
  );

  const health = await fetch(`${BASE_URL}/`);

  assert.ok(health.ok, "Express server is not reachable");

  // Verify that the HTTP server uses the test database too.
  const dbHealth = await fetch(`${BASE_URL}/api/db-test`);

  assert.ok(dbHealth.ok, "Server database health check failed");

  const serverDatabase = await dbHealth.json();

  assert.equal(
    serverDatabase.dbName,
    TEST_DB,
    "Refusing to run tests: Express server is not using social_media_test",
  );

  console.log("Server database verified:", serverDatabase.dbName);
}

async function cleanup() {
  const result = await pool.query(
    `DELETE FROM users
     WHERE username = ANY($1::text[])
     RETURNING user_id`,
    [testUsernames],
  );

  console.log(`Cleanup: deleted ${result.rowCount} test user(s)`);
}

async function runTests() {
  console.log("\n=== AUTHENTICATION INTEGRATION TESTS ===\n");

  await verifyEnvironment();

  initialCounts = await getCounts();
  console.log("Before tests:", initialCounts);

  console.log("\n--- Registration ---");

  await check("Register new account -> 201", async () => {
    const response = await request("POST", "/api/auth/register", account);

    assert.equal(response.status, 201);
    assert.equal(response.data.message, "Account created successfully");
    assert.equal(response.data.user.username, account.username);
    assert.equal(response.data.user.email, account.email);

    assert.ok(response.data.token);

    primaryUserId = response.data.user.user_id;
    primaryToken = response.data.token;
    registrationUser = response.data.user;
  });

  if (!primaryUserId || !primaryToken) {
    throw new Error(
      "Initial registration failed; dependent tests cannot continue",
    );
  }

  await check("Registration returns valid user ID", async () => {
    assert.ok(Number.isSafeInteger(primaryUserId));
    assert.ok(primaryUserId > 0);
  });

  await check("Registration does not expose password", async () => {
    assert.ok(registrationUser);
    assert.equal(registrationUser.password, undefined);
    assert.equal(registrationUser.password_hash, undefined);
  });

  await check("Duplicate username -> 409", async () => {
    const response = await request("POST", "/api/auth/register", {
      username: account.username,
      email: `other_${suffix}@example.com`,
      password: account.password,
    });

    assert.equal(response.status, 409);
  });

  await check("Duplicate email -> 409", async () => {
    const response = await request("POST", "/api/auth/register", {
      username: `other_${suffix}`,
      email: account.email,
      password: account.password,
    });

    assert.equal(response.status, 409);
  });

  const invalidRegistrations = [
    [
      "Missing username",
      {
        email: `missing_${suffix}@example.com`,
        password: "DemoPass123!",
      },
    ],
    [
      "Missing email",
      {
        username: `missing_${suffix}`,
        password: "DemoPass123!",
      },
    ],
    [
      "Missing password",
      {
        username: `missing_${suffix}`,
        email: `missing_${suffix}@example.com`,
      },
    ],
    [
      "Username too short",
      {
        username: "ab",
        email: `short_${suffix}@example.com`,
        password: "DemoPass123!",
      },
    ],
    [
      "Username too long",
      {
        username: "a".repeat(31),
        email: `long_${suffix}@example.com`,
        password: "DemoPass123!",
      },
    ],
    [
      "Username contains invalid characters",
      {
        username: "invalid name",
        email: `invalid_${suffix}@example.com`,
        password: "DemoPass123!",
      },
    ],
    [
      "Invalid email",
      {
        username: `invalid_${suffix}`,
        email: "not-an-email",
        password: "DemoPass123!",
      },
    ],
    [
      "Password too short",
      {
        username: `short_${suffix}`,
        email: `short_${suffix}@example.com`,
        password: "abc",
      },
    ],
    [
      "Password exceeds bcrypt 72-byte limit",
      {
        username: `long_${suffix}`,
        email: `long_${suffix}@example.com`,
        password: "A".repeat(73),
      },
    ],
    [
      "Bio too long",
      {
        username: `bio_${suffix}`,
        email: `bio_${suffix}@example.com`,
        password: "DemoPass123!",
        bio: "a".repeat(301),
      },
    ],
    [
      "Invalid username datatype",
      {
        username: 123,
        email: `type_${suffix}@example.com`,
        password: "DemoPass123!",
      },
    ],
    [
      "Invalid password datatype",
      {
        username: `type_${suffix}`,
        email: `type_${suffix}@example.com`,
        password: 12345678,
      },
    ],
  ];

  for (const [name, body] of invalidRegistrations) {
    await check(`${name} -> 400`, async () => {
      const response = await request("POST", "/api/auth/register", body);

      assert.equal(response.status, 400);
    });
  }

  console.log("\n--- Password Security ---");

  let storedHash;

  await check("Password is stored as a hash", async () => {
    const result = await pool.query(
      `SELECT password_hash
       FROM users
       WHERE user_id = $1`,
      [primaryUserId],
    );

    assert.equal(result.rowCount, 1);

    storedHash = result.rows[0].password_hash;

    assert.notEqual(storedHash, account.password);
    assert.match(storedHash, /^\$2[aby]\$/);
  });

  await check("bcrypt verifies correct password", async () => {
    assert.equal(await bcrypt.compare(account.password, storedHash), true);
  });

  await check("bcrypt rejects incorrect password", async () => {
    assert.equal(await bcrypt.compare("WrongPassword123!", storedHash), false);
  });

  console.log("\n--- Login ---");

  await check("Login with username -> 200", async () => {
    const response = await request("POST", "/api/auth/login", {
      identifier: account.username,
      password: account.password,
    });

    assert.equal(response.status, 200);
    assert.equal(response.data.user.user_id, primaryUserId);
    assert.ok(response.data.token);
    assert.equal(response.data.user.password_hash, undefined);
  });

  await check("Login with email -> 200", async () => {
    const response = await request("POST", "/api/auth/login", {
      identifier: account.email,
      password: account.password,
    });

    assert.equal(response.status, 200);
    assert.equal(response.data.user.user_id, primaryUserId);
  });

  await check("Wrong password -> 401", async () => {
    const response = await request("POST", "/api/auth/login", {
      identifier: account.username,
      password: "WrongPassword123!",
    });

    assert.equal(response.status, 401);
    assert.equal(response.data.message, "Invalid credentials");
  });

  await check("Nonexistent user -> 401", async () => {
    const response = await request("POST", "/api/auth/login", {
      identifier: `nobody_${suffix}`,
      password: "DemoPass123!",
    });

    assert.equal(response.status, 401);
  });

  const invalidLogins = [
    ["Missing identifier", { password: "DemoPass123!" }],
    ["Missing password", { identifier: account.username }],
    [
      "Empty identifier",
      {
        identifier: "",
        password: "DemoPass123!",
      },
    ],
    [
      "Empty password",
      {
        identifier: account.username,
        password: "",
      },
    ],
    [
      "Invalid identifier datatype",
      {
        identifier: 123,
        password: "DemoPass123!",
      },
    ],
    [
      "Invalid password datatype",
      {
        identifier: account.username,
        password: 123,
      },
    ],
  ];

  for (const [name, body] of invalidLogins) {
    await check(`${name} -> 400`, async () => {
      const response = await request("POST", "/api/auth/login", body);

      assert.equal(response.status, 400);
    });
  }

  console.log("\n--- Targeted Login Hardening ---");

  await check("Login with uppercase email -> 200", async () => {
    const response = await request("POST", "/api/auth/login", {
      identifier: account.email.toUpperCase(),
      password: account.password,
    });

    assert.equal(response.status, 200);
    assert.equal(response.data.user.user_id, primaryUserId);
    assert.equal(response.data.user.email, account.email);
    assert.ok(response.data.token);
  });

  await check("Login with mixed-case email -> 200", async () => {
    const mixedEmail = account.email.replace("@example.com", "@ExAmPlE.CoM");

    const response = await request("POST", "/api/auth/login", {
      identifier: mixedEmail,
      password: account.password,
    });

    assert.equal(response.status, 200);
    assert.equal(response.data.user.user_id, primaryUserId);
    assert.equal(response.data.user.email, account.email);
    assert.ok(response.data.token);
  });

  await check("Login with whitespace around email -> 200", async () => {
    const response = await request("POST", "/api/auth/login", {
      identifier: `  ${account.email.toUpperCase()}  `,
      password: account.password,
    });

    assert.equal(response.status, 200);
    assert.equal(response.data.user.user_id, primaryUserId);
    assert.equal(response.data.user.email, account.email);
  });

  await check("Incorrect username case remains invalid -> 401", async () => {
    const response = await request("POST", "/api/auth/login", {
      identifier: account.username.toUpperCase(),
      password: account.password,
    });

    assert.equal(response.status, 401);
    assert.equal(response.data.message, "Invalid credentials");
    assert.equal(response.data.token, undefined);
  });

  await check("Identifier exceeds 255 characters -> 400", async () => {
    const response = await request("POST", "/api/auth/login", {
      identifier: "a".repeat(256),
      password: account.password,
    });

    assert.equal(response.status, 400);
    assert.equal(response.data.message, "Invalid identifier or password");
    assert.equal(response.data.token, undefined);
  });

  await check("Password exceeds 72 ASCII bytes -> 400", async () => {
    const password = "A".repeat(73);

    assert.equal(Buffer.byteLength(password, "utf8"), 73);

    const response = await request("POST", "/api/auth/login", {
      identifier: account.username,
      password,
    });

    assert.equal(response.status, 400);
    assert.equal(response.data.message, "Invalid identifier or password");
    assert.equal(response.data.token, undefined);
  });

  await check("Password exceeds 72 UTF-8 bytes -> 400", async () => {
    const password = "é".repeat(37);

    assert.equal(password.length, 37);
    assert.equal(Buffer.byteLength(password, "utf8"), 74);

    const response = await request("POST", "/api/auth/login", {
      identifier: account.username,
      password,
    });

    assert.equal(response.status, 400);
    assert.equal(response.data.message, "Invalid identifier or password");
    assert.equal(response.data.token, undefined);
  });

  let boundaryUserId;

  await check(
    "Valid 72-byte password supports registration and login",
    async () => {
      assert.equal(Buffer.byteLength(boundaryAccount.password, "utf8"), 72);

      const registration = await request(
        "POST",
        "/api/auth/register",
        boundaryAccount,
      );

      assert.equal(registration.status, 201);

      boundaryUserId = registration.data.user.user_id;

      assert.ok(Number.isSafeInteger(boundaryUserId));
      assert.ok(boundaryUserId > 0);

      const login = await request("POST", "/api/auth/login", {
        identifier: boundaryAccount.username,
        password: boundaryAccount.password,
      });

      assert.equal(login.status, 200);
      assert.equal(login.data.user.user_id, boundaryUserId);
      assert.ok(login.data.token);
    },
  );

  await check(
    "Appending to valid 72-byte password cannot bypass bcrypt limit",
    async () => {
      assert.ok(boundaryUserId);

      const password = boundaryAccount.password + "X";

      assert.equal(Buffer.byteLength(password, "utf8"), 73);

      const result = await pool.query(
        `SELECT password_hash
       FROM users
       WHERE user_id = $1`,
        [boundaryUserId],
      );

      assert.equal(result.rowCount, 1);

      const hash = result.rows[0].password_hash;

      // Demonstrate bcrypt's silent truncation behavior.
      assert.equal(await bcrypt.compare(boundaryAccount.password, hash), true);

      assert.equal(await bcrypt.compare(password, hash), true);

      // The REST API must reject the oversized password
      // before bcrypt.compare() can authenticate it.
      const response = await request("POST", "/api/auth/login", {
        identifier: boundaryAccount.username,
        password,
      });

      assert.equal(response.status, 400);
      assert.equal(response.data.message, "Invalid identifier or password");
      assert.equal(response.data.token, undefined);
    },
  );

  console.log("\n--- JWT Validation ---");

  await check("JWT is signed with HS256", async () => {
    const decoded = jwt.decode(primaryToken, {
      complete: true,
    });

    assert.equal(decoded.header.alg, "HS256");
  });

  await check("JWT contains correct user ID", async () => {
    const payload = jwt.verify(primaryToken, process.env.JWT_SECRET, {
      algorithms: ["HS256"],
    });

    assert.equal(payload.userId, primaryUserId);
  });

  await check("JWT expires after 2 hours", async () => {
    const payload = jwt.verify(primaryToken, process.env.JWT_SECRET);

    assert.equal(payload.exp - payload.iat, 7200);
  });

  await check("Missing JWT -> 401", async () => {
    const response = await request("GET", "/api/auth/me");

    assert.equal(response.status, 401);
    assert.equal(response.data.message, "Authentication required");
  });

  await check("Malformed JWT -> 401", async () => {
    const response = await request(
      "GET",
      "/api/auth/me",
      undefined,
      "invalid.token.here",
    );

    assert.equal(response.status, 401);
  });

  await check("Tampered JWT -> 401", async () => {
    const [header, payload, signature] = primaryToken.split(".");

    const signatureBytes = Buffer.from(signature, "base64url");

    // Flip one bit in the actual signature.
    signatureBytes[0] ^= 0x01;

    const alteredSignature = signatureBytes.toString("base64url");

    const alteredToken = [header, payload, alteredSignature].join(".");

    assert.notEqual(alteredToken, primaryToken);

    const response = await request(
      "GET",
      "/api/auth/me",
      undefined,
      alteredToken,
    );

    assert.equal(response.status, 401);
  });

  await check("Expired JWT -> 401", async () => {
    const token = jwt.sign(
      {
        userId: primaryUserId,
        exp: Math.floor(Date.now() / 1000) - 60,
      },
      process.env.JWT_SECRET,
      { algorithm: "HS256" },
    );

    const response = await request("GET", "/api/auth/me", undefined, token);

    assert.equal(response.status, 401);
  });

  await check("Wrong JWT signing secret -> 401", async () => {
    const token = jwt.sign(
      { userId: primaryUserId },
      "a-different-secret-for-testing-only",
      { algorithm: "HS256" },
    );

    const response = await request("GET", "/api/auth/me", undefined, token);

    assert.equal(response.status, 401);
  });

  await check("JWT with string user ID -> 401", async () => {
    const token = jwt.sign(
      { userId: String(primaryUserId) },
      process.env.JWT_SECRET,
      { algorithm: "HS256" },
    );

    const response = await request("GET", "/api/auth/me", undefined, token);

    assert.equal(response.status, 401);
  });

  await check("JWT without user ID -> 401", async () => {
    const token = jwt.sign({ purpose: "test" }, process.env.JWT_SECRET, {
      algorithm: "HS256",
    });

    const response = await request("GET", "/api/auth/me", undefined, token);

    assert.equal(response.status, 401);
  });

  await check("JWT with negative user ID -> 401", async () => {
    const token = jwt.sign({ userId: -1 }, process.env.JWT_SECRET, {
      algorithm: "HS256",
    });

    const response = await request("GET", "/api/auth/me", undefined, token);

    assert.equal(response.status, 401);
    assert.equal(response.data.message, "Invalid token");
  });

  const invalidUserIds = [
    ["zero user ID", 0],
    ["fractional user ID", 1.5],
    ["user ID exceeds PostgreSQL INTEGER", 2147483648],
    ["unsafe JavaScript integer", Number.MAX_SAFE_INTEGER + 1],
  ];

  for (const [name, userId] of invalidUserIds) {
    await check(`JWT with ${name} -> 401`, async () => {
      const token = jwt.sign({ userId }, process.env.JWT_SECRET, {
        algorithm: "HS256",
      });

      const response = await request("GET", "/api/auth/me", undefined, token);

      assert.equal(response.status, 401);
      assert.equal(response.data.message, "Invalid token");
    });
  }

  await check("JWT with alg none -> 401", async () => {
    const token = [
      Buffer.from(
        JSON.stringify({
          alg: "none",
          typ: "JWT",
        }),
      ).toString("base64url"),
      Buffer.from(
        JSON.stringify({
          userId: primaryUserId,
        }),
      ).toString("base64url"),
      "",
    ].join(".");

    const response = await request("GET", "/api/auth/me", undefined, token);

    assert.equal(response.status, 401);
  });

  console.log("\n--- Authorized Profile Access ---");

  await check("Valid JWT -> 200", async () => {
    const response = await request(
      "GET",
      "/api/auth/me",
      undefined,
      primaryToken,
    );

    assert.equal(response.status, 200);
    assert.equal(response.data.user.user_id, primaryUserId);
    assert.equal(response.data.user.username, account.username);
  });

  await check("Profile has expected fields", async () => {
    const response = await request(
      "GET",
      "/api/auth/me",
      undefined,
      primaryToken,
    );

    const user = response.data.user;

    assert.equal(response.status, 200);
    assert.equal(user.post_count, 0);
    assert.equal(user.friend_count, 0);
    assert.equal(user.likes_received, 0);
  });

  await check("Profile does not leak credentials", async () => {
    const response = await request(
      "GET",
      "/api/auth/me",
      undefined,
      primaryToken,
    );

    assert.equal(response.status, 200);
    assert.equal(response.data.user.password, undefined);
    assert.equal(response.data.user.password_hash, undefined);
  });

  console.log("\n--- Deleted User Authorization ---");

  let deletedUserId;
  let deletedUserToken;

  await check("Register temporary user -> 201", async () => {
    const response = await request(
      "POST",
      "/api/auth/register",
      deletedAccount,
    );

    assert.equal(response.status, 201);

    deletedUserId = response.data.user.user_id;
    deletedUserToken = response.data.token;
  });

  if (deletedUserId && deletedUserToken) {
    await check("Temporary user's JWT works", async () => {
      const response = await request(
        "GET",
        "/api/auth/me",
        undefined,
        deletedUserToken,
      );

      assert.equal(response.status, 200);
    });

    await check("Delete temporary test user", async () => {
      const result = await pool.query(
        `DELETE FROM users
         WHERE user_id = $1 AND username = $2`,
        [deletedUserId, deletedAccount.username],
      );

      assert.equal(result.rowCount, 1);
    });

    await check("Deleted user's JWT -> 401", async () => {
      const response = await request(
        "GET",
        "/api/auth/me",
        undefined,
        deletedUserToken,
      );

      assert.equal(response.status, 401);
      assert.equal(response.data.message, "Account no longer exists");
    });
  }
}

async function main() {
  let executionError = null;
  let cleanupError = null;
  let countsRestored = false;

  try {
    await runTests();
  } catch (error) {
    executionError = error;
    console.error("\nTEST RUN ERROR:", error.message);
  } finally {
    try {
      // A second database guard before any cleanup DELETE.
      const db = await pool.query("SELECT current_database() AS name");

      if (db.rows[0].name === TEST_DB) {
        await cleanup();

        if (initialCounts) {
          const finalCounts = await getCounts();

          console.log("\nBefore:", initialCounts);
          console.log("After: ", finalCounts);

          assert.deepEqual(
            finalCounts,
            initialCounts,
            "Database record counts changed",
          );

          countsRestored = true;
          console.log("PASS: Original record counts preserved");
        }
      } else {
        throw new Error("Cleanup blocked: wrong database");
      }
    } catch (error) {
      cleanupError = error;
      console.error("CLEANUP ERROR:", error.message);
    }

    await pool.end();
  }

  console.log("\n========== TEST SUMMARY ==========");
  console.log(`Passed: ${passed}`);
  console.log(`Failed: ${failed}`);
  console.log(
    `Database integrity: ${countsRestored ? "PASSED" : "NOT VERIFIED"}`,
  );
  console.log("==================================");

  if (
    executionError ||
    cleanupError ||
    !countsRestored ||
    failed > 0 ||
    passed !== 62
  ) {
    process.exitCode = 1;
  } else {
    console.log("\nALL AUTH TESTS PASSED");
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
