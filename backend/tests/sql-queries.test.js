require("dotenv").config();

const assert = require("node:assert/strict");
const { randomBytes } = require("node:crypto");
const pool = require("../db");
const Q = require("../db/queries");

let passed = 0;
let savepointNumber = 0;

function check(condition, name) {
  assert.ok(condition, name);
  passed++;
  console.log(`PASS ${passed}: ${name}`);
}

async function counts(client) {
  const result = await client.query(`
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

// Expected PostgreSQL errors need SAVEPOINTs.
// Otherwise one SQL error aborts the entire transaction.
async function expectPgError(client, sql, params, expectedCode, name) {
  const savepoint = `test_sp_${++savepointNumber}`;

  await client.query(`SAVEPOINT ${savepoint}`);

  let actualError = null;

  try {
    await client.query(sql, params);
  } catch (error) {
    actualError = error;
  } finally {
    await client.query(`ROLLBACK TO SAVEPOINT ${savepoint}`);
    await client.query(`RELEASE SAVEPOINT ${savepoint}`);
  }

  check(actualError !== null && actualError.code === expectedCode, name);
}

async function main() {
  let client;
  let transactionStarted = false;
  let baseline;

  try {
    client = await pool.connect();

    // Safety: never run write tests on the main database.
    const connection = await client.query(`
      SELECT current_database() AS db,
             current_user AS db_user
    `);

    const database = connection.rows[0].db;

    if (database !== "social_media_test") {
      throw new Error(
        `SAFETY STOP: connected to ${database}, not social_media_test`,
      );
    }

    console.log("Connected:", connection.rows[0]);

    baseline = await counts(client);
    console.log("Before tests:", baseline);

    await client.query("BEGIN");
    transactionStarted = true;

    // ==================================================
    // PART 1: SELECT QUERY SMOKE TESTS
    // ==================================================

    console.log("\n=== PART 1: SELECT QUERIES ===");

    const selectTests = [
      ["users.profile", Q.users.profile, [1]],
      ["users.search", Q.users.search, ["CS", 10]],
      ["posts.feed", Q.posts.feed, [1, 3, 0]],
      ["posts.details", Q.posts.details, [22, 1]],
      ["posts.byUser", Q.posts.byUser, [5]],
      ["posts.search", Q.posts.search, ["STUDY", 10]],
      ["comments.forPost", Q.comments.forPost, [22]],
      ["likes.likers", Q.likes.likers, [22]],
      ["friendships.friends", Q.friendships.friends, [1]],
      ["friendships.incoming", Q.friendships.incoming, [7]],
      ["friendships.outgoing", Q.friendships.outgoing, [19]],
      ["friendships.statusWith", Q.friendships.statusWith, [1, 5]],
      ["friendships.suggestions", Q.friendships.suggestions, [1, 10]],
      ["notifications.list", Q.notifications.list, [1, 5]],
      ["notifications.unreadCount", Q.notifications.unreadCount, [20]],
      ["reports.topPosts", Q.reports.topPosts, [5]],
      ["reports.mostActiveUsers", Q.reports.mostActiveUsers, [5]],
      ["reports.usersWithoutPosts", Q.reports.usersWithoutPosts, []],
    ];

    for (const [name, sql, params] of selectTests) {
      const result = await client.query(sql, params);

      check(Array.isArray(result.rows), name);
    }

    // ==================================================
    // PART 2: USERS CRUD
    // ==================================================

    console.log("\n=== PART 2: USERS CRUD ===");

    const suffix = randomBytes(4).toString("hex");

    async function createUser(label) {
      const username = `sql_${label}_${suffix}`;

      const result = await client.query(Q.users.create, [
        username,
        `${username}@example.com`,
        "test_hash_only",
        "SQL testing account",
      ]);

      check(
        result.rowCount === 1 && result.rows[0].username === username,
        `users.create (${label})`,
      );

      return result.rows[0];
    }

    const alice = await createUser("alice");
    const bob = await createUser("bob");
    const charlie = await createUser("charlie");

    const a = alice.user_id;
    const b = bob.user_id;
    const c = charlie.user_id;

    const login = await client.query(Q.users.findForLogin, [alice.username]);

    check(
      login.rowCount === 1 && login.rows[0].password_hash === "test_hash_only",
      "users.findForLogin",
    );

    const profile = await client.query(Q.users.profile, [a]);

    check(
      profile.rowCount === 1 && profile.rows[0].post_count === 0,
      "users.profile (new account)",
    );

    const withoutPosts = await client.query(Q.reports.usersWithoutPosts);

    check(
      withoutPosts.rows.some((u) => u.user_id === a),
      "reports.usersWithoutPosts (positive test)",
    );

    const updatedProfile = await client.query(Q.users.updateProfile, [
      a,
      "alice_updated@example.com",
      "Updated bio",
    ]);

    check(
      updatedProfile.rowCount === 1 &&
        updatedProfile.rows[0].bio === "Updated bio",
      "users.updateProfile",
    );

    await client.query(Q.users.updatePassword, [a, "new_test_hash"]);

    const newLogin = await client.query(Q.users.findForLogin, [alice.username]);

    check(
      newLogin.rows[0].password_hash === "new_test_hash",
      "users.updatePassword",
    );

    // ==================================================
    // PART 3: POSTS CRUD
    // ==================================================

    console.log("\n=== PART 3: POSTS CRUD ===");

    const createdPost = await client.query(Q.posts.create, [
      a,
      "SQL testing post",
    ]);

    const postId = createdPost.rows[0].post_id;

    check(
      createdPost.rowCount === 1 && createdPost.rows[0].user_id === a,
      "posts.create",
    );

    const details = await client.query(Q.posts.details, [postId, a]);

    check(
      details.rowCount === 1 && details.rows[0].content === "SQL testing post",
      "posts.details (new post)",
    );

    const updatedPost = await client.query(Q.posts.update, [
      postId,
      a,
      "Edited SQL testing post",
    ]);

    check(
      updatedPost.rowCount === 1 &&
        updatedPost.rows[0].content === "Edited SQL testing post",
      "posts.update (owner)",
    );

    const unauthorizedPostUpdate = await client.query(Q.posts.update, [
      postId,
      b,
      "Unauthorized edit",
    ]);

    check(
      unauthorizedPostUpdate.rowCount === 0,
      "posts.update (non-owner blocked)",
    );

    const unauthorizedPostDelete = await client.query(Q.posts.remove, [
      postId,
      b,
    ]);

    check(
      unauthorizedPostDelete.rowCount === 0,
      "posts.remove (non-owner blocked)",
    );

    await expectPgError(
      client,
      Q.posts.create,
      [a, "   "],
      "23514",
      "posts content CHECK constraint",
    );

    // ==================================================
    // PART 4: COMMENTS + NOTIFICATIONS
    // ==================================================

    console.log("\n=== PART 4: COMMENTS ===");

    const createdComment = await client.query(Q.comments.create, [
      postId,
      b,
      "Bob's test comment",
    ]);

    const commentId = createdComment.rows[0].comment_id;

    check(
      createdComment.rowCount === 1 && createdComment.rows[0].user_id === b,
      "comments.create",
    );

    const postComments = await client.query(Q.comments.forPost, [postId]);

    check(
      postComments.rows.some((row) => row.comment_id === commentId),
      "comments.forPost (new comment)",
    );

    const commentNotifications = await client.query(Q.notifications.list, [
      a,
      20,
    ]);

    check(
      commentNotifications.rows.some(
        (n) =>
          n.type === "comment" &&
          n.message === `${bob.username} commented on your post`,
      ),
      "comments.create notification",
    );

    const changedComment = await client.query(Q.comments.update, [
      commentId,
      b,
      "Edited comment",
    ]);

    check(
      changedComment.rowCount === 1 &&
        changedComment.rows[0].content === "Edited comment",
      "comments.update (owner)",
    );

    const unauthorizedCommentUpdate = await client.query(Q.comments.update, [
      commentId,
      c,
      "Unauthorized edit",
    ]);

    check(
      unauthorizedCommentUpdate.rowCount === 0,
      "comments.update (non-owner blocked)",
    );

    const selfComment = await client.query(Q.comments.create, [
      postId,
      a,
      "Comment on my own post",
    ]);

    check(selfComment.rowCount === 1, "comments.create (own post)");

    const notificationsAfterSelfComment = await client.query(
      Q.notifications.list,
      [a, 20],
    );

    check(
      notificationsAfterSelfComment.rowCount === commentNotifications.rowCount,
      "comments.create (no self-notification)",
    );

    await expectPgError(
      client,
      Q.comments.create,
      [postId, b, "   "],
      "23514",
      "comments content CHECK constraint",
    );

    const removedComment = await client.query(Q.comments.remove, [
      commentId,
      a,
    ]);

    check(removedComment.rowCount === 1, "comments.remove (post owner)");

    // ==================================================
    // PART 5: LIKES
    // ==================================================

    console.log("\n=== PART 5: LIKES ===");

    const firstLike = await client.query(Q.likes.like, [b, postId]);

    check(firstLike.rowCount === 1, "likes.like");

    const duplicateLike = await client.query(Q.likes.like, [b, postId]);

    check(duplicateLike.rowCount === 0, "likes.like (duplicate ignored)");

    const likers = await client.query(Q.likes.likers, [postId]);

    check(
      likers.rows.some((u) => u.user_id === b),
      "likes.likers",
    );

    const likeNotifications = await client.query(Q.notifications.list, [a, 20]);

    check(
      likeNotifications.rows.filter((n) => n.type === "like").length === 1,
      "likes.like notification (no duplicate)",
    );

    const unlike = await client.query(Q.likes.unlike, [b, postId]);

    check(unlike.rowCount === 1, "likes.unlike");

    const unlikeAgain = await client.query(Q.likes.unlike, [b, postId]);

    check(unlikeAgain.rowCount === 0, "likes.unlike (already unliked)");

    const beforeSelfLike = await client.query(Q.notifications.list, [a, 20]);

    await client.query(Q.likes.like, [a, postId]);

    const afterSelfLike = await client.query(Q.notifications.list, [a, 20]);

    check(
      beforeSelfLike.rowCount === afterSelfLike.rowCount,
      "likes.like (no self-notification)",
    );

    // ==================================================
    // PART 6: FRIENDSHIPS
    // ==================================================

    console.log("\n=== PART 6: FRIENDSHIPS ===");

    const requestBA = await client.query(Q.friendships.sendRequest, [b, a]);

    check(
      requestBA.rowCount === 1 && requestBA.rows[0].status === "pending",
      "friendships.sendRequest",
    );

    const incomingA = await client.query(Q.friendships.incoming, [a]);

    check(
      incomingA.rows.some((u) => u.user_id === b),
      "friendships.incoming",
    );

    const outgoingB = await client.query(Q.friendships.outgoing, [b]);

    check(
      outgoingB.rows.some((u) => u.user_id === a),
      "friendships.outgoing",
    );

    await expectPgError(
      client,
      Q.friendships.sendRequest,
      [a, b],
      "23505",
      "friendships duplicate reverse request",
    );

    await expectPgError(
      client,
      Q.friendships.sendRequest,
      [a, a],
      "23514",
      "friendships self-request CHECK constraint",
    );

    const acceptedBA = await client.query(Q.friendships.accept, [b, a]);

    check(
      acceptedBA.rowCount === 1 && acceptedBA.rows[0].status === "accepted",
      "friendships.accept",
    );

    const friendsA = await client.query(Q.friendships.friends, [a]);

    check(
      friendsA.rows.some((u) => u.user_id === b),
      "friendships.friends",
    );

    const acceptedNotification = await client.query(Q.notifications.list, [
      b,
      20,
    ]);

    check(
      acceptedNotification.rows.some((n) => n.type === "friend_accepted"),
      "friendships.accept notification",
    );

    // Make Bob and Charlie friends.
    await client.query(Q.friendships.sendRequest, [b, c]);
    await client.query(Q.friendships.accept, [b, c]);

    const suggestions = await client.query(Q.friendships.suggestions, [a, 20]);

    check(
      suggestions.rows.some((u) => u.user_id === c && u.mutual_friends === 1),
      "friendships.suggestions (mutual friend)",
    );

    // Pending friendship should exclude Charlie.
    await client.query(Q.friendships.sendRequest, [a, c]);

    const suggestionsPending = await client.query(Q.friendships.suggestions, [
      a,
      20,
    ]);

    check(
      !suggestionsPending.rows.some((u) => u.user_id === c),
      "friendships.suggestions (pending excluded)",
    );

    const declined = await client.query(Q.friendships.decline, [a, c]);

    check(
      declined.rowCount === 1 && declined.rows[0].status === "declined",
      "friendships.decline",
    );

    const friendshipStatus = await client.query(Q.friendships.statusWith, [
      c,
      a,
    ]);

    check(
      friendshipStatus.rows[0].status === "declined",
      "friendships.statusWith",
    );

    const removedFriendship = await client.query(Q.friendships.remove, [a, c]);

    check(removedFriendship.rowCount === 1, "friendships.remove");

    // ==================================================
    // PART 7: NOTIFICATIONS CRUD
    // ==================================================

    console.log("\n=== PART 7: NOTIFICATIONS ===");

    const notificationsA = await client.query(Q.notifications.list, [a, 20]);

    check(notificationsA.rowCount >= 3, "notifications.list");

    const unreadA = await client.query(Q.notifications.unreadCount, [a]);

    check(unreadA.rows[0].unread >= 3, "notifications.unreadCount");

    const notificationId = notificationsA.rows[0].notification_id;

    const markedRead = await client.query(Q.notifications.markRead, [
      notificationId,
      a,
    ]);

    check(markedRead.rowCount === 1, "notifications.markRead");

    await client.query(Q.notifications.markAllRead, [a]);

    const unreadAfter = await client.query(Q.notifications.unreadCount, [a]);

    check(unreadAfter.rows[0].unread === 0, "notifications.markAllRead");

    const removedNotification = await client.query(Q.notifications.remove, [
      notificationId,
      a,
    ]);

    check(removedNotification.rowCount === 1, "notifications.remove");

    await client.query(Q.notifications.clearRead, [a]);

    const afterClear = await client.query(Q.notifications.list, [a, 20]);

    check(afterClear.rowCount === 0, "notifications.clearRead");

    // ==================================================
    // PART 8: DELETE + CASCADE
    // ==================================================

    console.log("\n=== PART 8: DELETE + CASCADE ===");

    // Charlie creates a post.
    const charliePost = await client.query(Q.posts.create, [
      c,
      "Charlie's test post",
    ]);

    const charliePostId = charliePost.rows[0].post_id;

    // Bob comments and Alice likes Charlie's post.
    await client.query(Q.comments.create, [
      charliePostId,
      b,
      "Comment before cascade",
    ]);

    await client.query(Q.likes.like, [a, charliePostId]);

    const deletedCharlie = await client.query(Q.users.remove, [c]);

    check(deletedCharlie.rowCount === 1, "users.remove");

    const postAfterCascade = await client.query(Q.posts.details, [
      charliePostId,
      a,
    ]);

    check(postAfterCascade.rowCount === 0, "ON DELETE CASCADE (posts)");

    const commentsAfterCascade = await client.query(Q.comments.forPost, [
      charliePostId,
    ]);

    check(commentsAfterCascade.rowCount === 0, "ON DELETE CASCADE (comments)");

    const likesAfterCascade = await client.query(Q.likes.likers, [
      charliePostId,
    ]);

    check(likesAfterCascade.rowCount === 0, "ON DELETE CASCADE (likes)");

    const friendshipAfterCascade = await client.query(
      Q.friendships.statusWith,
      [b, c],
    );

    check(
      friendshipAfterCascade.rowCount === 0,
      "ON DELETE CASCADE (friendships)",
    );

    const deletedPost = await client.query(Q.posts.remove, [postId, a]);

    check(deletedPost.rowCount === 1, "posts.remove (owner)");

    const deletedPostDetails = await client.query(Q.posts.details, [postId, a]);

    check(deletedPostDetails.rowCount === 0, "posts.remove verification");

    // ==================================================
    // PART 9: FINAL VERIFICATION
    // ==================================================

    console.log("\n=== PART 9: FINAL VERIFICATION ===");

    const remainingUsers = await client.query(Q.users.profile, [a]);

    check(remainingUsers.rowCount === 1, "remaining user still accessible");

    console.log(`\nALL ${passed} TESTS PASSED`);
  } catch (error) {
    console.error("\nTEST FAILED:", error.message);

    if (error.code) {
      console.error("PostgreSQL error code:", error.code);
    }

    process.exitCode = 1;
  } finally {
    if (client) {
      try {
        if (transactionStarted) {
          await client.query("ROLLBACK");
          console.log("\nROLLBACK completed.");
        }

        if (baseline) {
          const after = await counts(client);

          console.log("Before:", baseline);
          console.log("After: ", after);

          check(
            JSON.stringify(after) === JSON.stringify(baseline),
            "original record counts preserved",
          );
        }
      } catch (cleanupError) {
        console.error("Cleanup failed:", cleanupError);
        process.exitCode = 1;
      } finally {
        client.release();
      }
    }

    await pool.end();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
