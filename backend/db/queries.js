// SQL operations for the Social Media Platform (application layer).
//
// Plain SQL run through the PostgreSQL driver (`pg`), with no ORM. Each entry
// is a parameterized statement: pass the values in order as $1, $2, ...
//
//   const { Pool } = require("pg");
//   const Q = require("./queries");
//   const pool = new Pool();                       // reads PG* settings from .env
//   const { rows } = await pool.query(Q.posts.feed, [currentUserId, 20, 0]);
//
// Parameters always go in the values array, never pasted into the SQL string,
// which keeps the app safe from SQL injection.
//
// "me" means the logged-in user's user_id. Statements that change data owned
// by a user check ownership in the WHERE clause, so they affect 0 rows when
// someone else's id is passed. The route can then answer 403/404.

const users = {
  // INSERT. Sign up. [username, email, password_hash, bio] -> new user (no hash)
  create: `
    INSERT INTO users (username, email, password_hash, bio)
    VALUES ($1, $2, $3, $4)
    RETURNING user_id, username, email, bio, created_at`,

  // SELECT. Log in. [username or email] -> user row including password_hash to compare
  findForLogin: `
    SELECT user_id, username, email, password_hash
    FROM users
    WHERE username = $1 OR email = $1`,

  // SELECT. Retrieve password hash for password verification. [me]
  findPasswordById: `
  SELECT password_hash
  FROM users
  WHERE user_id = $1`,

  // SELECT. Profile page with counts. [user_id]
  profile: `
    SELECT u.user_id, u.username, u.bio, u.created_at,
           (SELECT COUNT(*) FROM posts p WHERE p.user_id = u.user_id)::int AS post_count,
           (SELECT COUNT(*) FROM friendships f
             WHERE f.status = 'accepted'
               AND u.user_id IN (f.requester_id, f.receiver_id))::int     AS friend_count,
           (SELECT COUNT(*) FROM likes l JOIN posts p ON p.post_id = l.post_id
             WHERE p.user_id = u.user_id)::int                             AS likes_received
    FROM users u
    WHERE u.user_id = $1`,

  // SELECT. Search people by username or bio (case-insensitive). [search text, limit]
  search: `
    SELECT user_id, username, bio
    FROM users
    WHERE username ILIKE '%' || $1 || '%' OR bio ILIKE '%' || $1 || '%'
    ORDER BY username
    LIMIT $2`,

  // UPDATE. Edit own profile. [me, email, bio]
  // NULL means the field was not provided.
  updateProfile: `
  UPDATE users
  SET email = COALESCE($2, email),
      bio = COALESCE($3, bio)
  WHERE user_id = $1
  RETURNING user_id, username, email, bio`,

  // UPDATE. Change password (app hashes it first). [me, new password_hash]
  updatePassword: `
    UPDATE users SET password_hash = $2 WHERE user_id = $1`,

  // UPDATE. Change password only if the verified hash is unchanged.
  // [me, new password_hash, current password_hash]
  changePassword: `
  UPDATE users
  SET password_hash = $2
  WHERE user_id = $1
    AND password_hash = $3
  RETURNING user_id`,

  // DELETE. Delete account. Cascades to posts, comments, likes, friendships, notifications. [me]
  remove: `
    DELETE FROM users WHERE user_id = $1 RETURNING user_id`,

  // DELETE. Delete account after password verification. [me, verified hash]
  removeVerified: `
  DELETE FROM users
  WHERE user_id = $1
    AND password_hash = $2
  RETURNING user_id`,
};

const posts = {
  // INSERT. New post. [me, content]
  create: `
    INSERT INTO posts (user_id, content)
    VALUES ($1, $2)
    RETURNING post_id, user_id, content, created_at`,

  // SELECT. Home feed: posts from ALL users, newest first, with author and counts.
  // [me, limit, offset]. liked_by_me lets the UI show a filled heart.
  feed: `
    SELECT p.post_id, p.content, p.created_at,
           u.user_id, u.username,
           (SELECT COUNT(*) FROM likes l    WHERE l.post_id = p.post_id)::int AS like_count,
           (SELECT COUNT(*) FROM comments c WHERE c.post_id = p.post_id)::int AS comment_count,
           EXISTS (SELECT 1 FROM likes l
                   WHERE l.post_id = p.post_id AND l.user_id = $1)          AS liked_by_me
    FROM posts p
    JOIN users u ON u.user_id = p.user_id
    ORDER BY p.created_at DESC, p.post_id DESC
    LIMIT $2 OFFSET $3`,

  // SELECT. One post with author and counts. [post_id, me]
  details: `
    SELECT p.post_id, p.content, p.created_at,
           u.user_id, u.username,
           (SELECT COUNT(*) FROM likes l    WHERE l.post_id = p.post_id)::int AS like_count,
           (SELECT COUNT(*) FROM comments c WHERE c.post_id = p.post_id)::int AS comment_count,
           EXISTS (SELECT 1 FROM likes l
                   WHERE l.post_id = p.post_id AND l.user_id = $2)          AS liked_by_me
    FROM posts p
    JOIN users u ON u.user_id = p.user_id
    WHERE p.post_id = $1`,

  // SELECT. A user's posts on their profile. [user_id]
  byUser: `
    SELECT p.post_id, p.content, p.created_at,
           (SELECT COUNT(*) FROM likes l    WHERE l.post_id = p.post_id)::int AS like_count,
           (SELECT COUNT(*) FROM comments c WHERE c.post_id = p.post_id)::int AS comment_count
    FROM posts p
    WHERE p.user_id = $1
    ORDER BY p.created_at DESC`,

  // SELECT. Search posts by keyword. [search text, limit]
  search: `
    SELECT p.post_id, p.content, p.created_at, u.username
    FROM posts p
    JOIN users u ON u.user_id = p.user_id
    WHERE p.content ILIKE '%' || $1 || '%'
    ORDER BY p.created_at DESC
    LIMIT $2`,

  // UPDATE. Edit own post. [post_id, me, content]
  update: `
    UPDATE posts SET content = $3
    WHERE post_id = $1 AND user_id = $2
    RETURNING post_id, content, created_at`,

  // DELETE. Delete own post. Cascades to its comments and likes. [post_id, me]
  remove: `
    DELETE FROM posts WHERE post_id = $1 AND user_id = $2 RETURNING post_id`,
};

const comments = {
  // INSERT. Comment on a post and notify the post's author in one statement
  // (no notification when commenting on your own post). [post_id, me, content]
  create: `
    WITH new_comment AS (
      INSERT INTO comments (post_id, user_id, content)
      VALUES ($1, $2, $3)
      RETURNING comment_id, post_id, user_id, content, created_at
    ), notify AS (
      INSERT INTO notifications (user_id, type, message)
      SELECT p.user_id, 'comment', u.username || ' commented on your post'
      FROM new_comment nc
      JOIN posts p ON p.post_id = nc.post_id
      JOIN users u ON u.user_id = nc.user_id
      WHERE p.user_id <> nc.user_id
    )
    SELECT * FROM new_comment`,

  // SELECT. All comments on a post, oldest first, with author. [post_id]
  forPost: `
    SELECT c.comment_id, c.content, c.created_at, u.user_id, u.username
    FROM comments c
    JOIN users u ON u.user_id = c.user_id
    WHERE c.post_id = $1
    ORDER BY c.created_at, c.comment_id`,

  // UPDATE. Edit own comment. [comment_id, me, content]
  update: `
    UPDATE comments SET content = $3
    WHERE comment_id = $1 AND user_id = $2
    RETURNING comment_id, content`,

  // DELETE. Delete a comment: its author, or the author of the post it is on. [comment_id, me]
  remove: `
    DELETE FROM comments c
    USING posts p
    WHERE c.comment_id = $1
      AND p.post_id = c.post_id
      AND (c.user_id = $2 OR p.user_id = $2)
    RETURNING c.comment_id`,
};

const likes = {
  // INSERT. Like a post and notify its author (no-op if already liked; no
  // notification for liking your own post). [me, post_id] -> 1 row if newly liked
  like: `
    WITH new_like AS (
      INSERT INTO likes (user_id, post_id)
      VALUES ($1, $2)
      ON CONFLICT (user_id, post_id) DO NOTHING
      RETURNING user_id, post_id
    ), notify AS (
      INSERT INTO notifications (user_id, type, message)
      SELECT p.user_id, 'like', u.username || ' liked your post'
      FROM new_like nl
      JOIN posts p ON p.post_id = nl.post_id
      JOIN users u ON u.user_id = nl.user_id
      WHERE p.user_id <> nl.user_id
    )
    SELECT * FROM new_like`,

  // DELETE. Unlike. [me, post_id]
  unlike: `
    DELETE FROM likes WHERE user_id = $1 AND post_id = $2 RETURNING post_id`,

  // SELECT. Who liked a post. [post_id]
  likers: `
    SELECT u.user_id, u.username, l.created_at
    FROM likes l
    JOIN users u ON u.user_id = l.user_id
    WHERE l.post_id = $1
    ORDER BY l.created_at DESC`,
};

const friendships = {
  // INSERT. Send a friend request and notify the receiver. Fails with a unique
  // violation (code 23505) if the two users already have a friendship row
  // in either direction. [me, receiver_id]
  sendRequest: `
    WITH req AS (
      INSERT INTO friendships (requester_id, receiver_id, status)
      VALUES ($1, $2, 'pending')
      RETURNING requester_id, receiver_id, status, requested_at
    ), notify AS (
      INSERT INTO notifications (user_id, type, message)
      SELECT req.receiver_id, 'friend_request', u.username || ' sent you a friend request'
      FROM req JOIN users u ON u.user_id = req.requester_id
    )
    SELECT * FROM req`,

  // UPDATE. Accept a pending request sent to me, and notify the requester. [requester_id, me]
  accept: `
    WITH acc AS (
      UPDATE friendships SET status = 'accepted'
      WHERE requester_id = $1 AND receiver_id = $2 AND status = 'pending'
      RETURNING requester_id, receiver_id, status
    ), notify AS (
      INSERT INTO notifications (user_id, type, message)
      SELECT acc.requester_id, 'friend_accepted', u.username || ' accepted your friend request'
      FROM acc JOIN users u ON u.user_id = acc.receiver_id
    )
    SELECT * FROM acc`,

  // UPDATE. Decline a pending request sent to me. [requester_id, me]
  decline: `
    UPDATE friendships SET status = 'declined'
    WHERE requester_id = $1 AND receiver_id = $2 AND status = 'pending'
    RETURNING requester_id, receiver_id, status`,

  // DELETE. Unfriend, cancel a sent request, or clear a declined one (either side). [me, other_user_id]
  remove: `
    DELETE FROM friendships
    WHERE (requester_id = $1 AND receiver_id = $2)
       OR (requester_id = $2 AND receiver_id = $1)
    RETURNING requester_id, receiver_id, status`,

  // SELECT. My friends (accepted, either direction). [me]
  friends: `
    SELECT u.user_id, u.username, u.bio, f.requested_at AS friends_since
    FROM friendships f
    JOIN users u
      ON u.user_id = CASE WHEN f.requester_id = $1 THEN f.receiver_id ELSE f.requester_id END
    WHERE f.status = 'accepted' AND $1 IN (f.requester_id, f.receiver_id)
    ORDER BY u.username`,

  // SELECT. Requests waiting for my answer. [me]
  incoming: `
    SELECT u.user_id, u.username, f.requested_at
    FROM friendships f
    JOIN users u ON u.user_id = f.requester_id
    WHERE f.receiver_id = $1 AND f.status = 'pending'
    ORDER BY f.requested_at DESC`,

  // SELECT. Requests I sent that are still pending. [me]
  outgoing: `
    SELECT u.user_id, u.username, f.requested_at
    FROM friendships f
    JOIN users u ON u.user_id = f.receiver_id
    WHERE f.requester_id = $1 AND f.status = 'pending'
    ORDER BY f.requested_at DESC`,

  // SELECT. Status between me and another user, for the profile button.
  // [me, other_user_id] -> no rows means "not friends".
  statusWith: `
    SELECT requester_id, receiver_id, status
    FROM friendships
    WHERE (requester_id = $1 AND receiver_id = $2)
       OR (requester_id = $2 AND receiver_id = $1)`,

  // SELECT. "People you may know": friends of my friends I am not connected to,
  // ranked by mutual friends. [me, limit]
  suggestions: `
    WITH my_friends AS (
      SELECT CASE WHEN requester_id = $1 THEN receiver_id ELSE requester_id END AS friend_id
      FROM friendships
      WHERE status = 'accepted' AND $1 IN (requester_id, receiver_id)
    ), fof AS (
      SELECT CASE WHEN f.requester_id = mf.friend_id THEN f.receiver_id ELSE f.requester_id END AS user_id
      FROM friendships f
      JOIN my_friends mf ON mf.friend_id IN (f.requester_id, f.receiver_id)
      WHERE f.status = 'accepted'
    )
    SELECT u.user_id, u.username, COUNT(*)::int AS mutual_friends
    FROM fof
    JOIN users u ON u.user_id = fof.user_id
    WHERE fof.user_id <> $1
      AND NOT EXISTS (SELECT 1 FROM friendships f
                      WHERE (f.requester_id = $1 AND f.receiver_id = fof.user_id)
                         OR (f.requester_id = fof.user_id AND f.receiver_id = $1))
    GROUP BY u.user_id, u.username
    ORDER BY mutual_friends DESC, u.username
    LIMIT $2`,
};

const notifications = {
  // SELECT. My notifications, newest first. [me, limit]
  list: `
    SELECT notification_id, type, message, is_read, created_at
    FROM notifications
    WHERE user_id = $1
    ORDER BY created_at DESC, notification_id DESC
    LIMIT $2`,

  // SELECT. Unread badge count. [me]
  unreadCount: `
    SELECT COUNT(*)::int AS unread FROM notifications WHERE user_id = $1 AND NOT is_read`,

  // UPDATE. Mark one as read. [notification_id, me]
  markRead: `
    UPDATE notifications SET is_read = TRUE
    WHERE notification_id = $1 AND user_id = $2
    RETURNING notification_id`,

  // UPDATE. Mark all as read. [me]
  markAllRead: `
    UPDATE notifications SET is_read = TRUE WHERE user_id = $1 AND NOT is_read`,

  // DELETE. Dismiss one. [notification_id, me]
  remove: `
    DELETE FROM notifications WHERE notification_id = $1 AND user_id = $2
    RETURNING notification_id`,

  // DELETE. Clear all read notifications. [me]
  clearRead: `
    DELETE FROM notifications WHERE user_id = $1 AND is_read`,
};

// Read-only summaries, useful for an "Explore" page or the demo.
const reports = {
  // SELECT. Most liked posts. [limit]
  topPosts: `
    SELECT p.post_id, p.content, u.username, COUNT(l.user_id)::int AS like_count
    FROM posts p
    JOIN users u ON u.user_id = p.user_id
    LEFT JOIN likes l ON l.post_id = p.post_id
    GROUP BY p.post_id, p.content, u.username
    ORDER BY like_count DESC, p.post_id
    LIMIT $1`,

  // SELECT. Most active users by posts + comments. [limit]
  mostActiveUsers: `
    SELECT u.user_id, u.username,
           COUNT(DISTINCT p.post_id)::int    AS posts,
           COUNT(DISTINCT c.comment_id)::int AS comments,
           (COUNT(DISTINCT p.post_id) + COUNT(DISTINCT c.comment_id))::int AS activity
    FROM users u
    LEFT JOIN posts p    ON p.user_id = u.user_id
    LEFT JOIN comments c ON c.user_id = u.user_id
    GROUP BY u.user_id, u.username
    ORDER BY activity DESC, u.username
    LIMIT $1`,

  // SELECT. Users who have never posted. []
  usersWithoutPosts: `
    SELECT u.user_id, u.username
    FROM users u
    WHERE NOT EXISTS (SELECT 1 FROM posts p WHERE p.user_id = u.user_id)
    ORDER BY u.username`,
};

module.exports = {
  users,
  posts,
  comments,
  likes,
  friendships,
  notifications,
  reports,
};
