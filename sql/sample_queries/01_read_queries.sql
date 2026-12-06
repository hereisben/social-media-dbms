-- Sample read queries (SELECT). Run against social_media_test. These only read data.

-- 1. Home feed: newest posts with like and comment counts
SELECT p.post_id, u.username, LEFT(p.content, 50) AS content, p.created_at,
       (SELECT COUNT(*) FROM likes l WHERE l.post_id = p.post_id) AS likes,
       (SELECT COUNT(*) FROM comments c WHERE c.post_id = p.post_id) AS comments
FROM posts p
JOIN users u ON u.user_id = p.user_id
ORDER BY p.created_at DESC
LIMIT 10;

-- 2. Top posts by number of likes (join + aggregation)
SELECT p.post_id, p.content, u.username, COUNT(l.user_id)::int AS like_count
FROM posts p
JOIN users u ON u.user_id = p.user_id
LEFT JOIN likes l ON l.post_id = p.post_id
GROUP BY p.post_id, p.content, u.username
ORDER BY like_count DESC, p.post_id
LIMIT 5;

-- 3. Search posts (case-insensitive)
SELECT p.post_id, u.username, p.content
FROM posts p
JOIN users u ON u.user_id = p.user_id
WHERE p.content ILIKE '%study%';

-- 4. Search users by username or bio
SELECT user_id, username, bio
FROM users
WHERE username ILIKE '%coffee%' OR bio ILIKE '%coffee%';

-- 5. One user's profile with post, like and friend counts
SELECT u.username, u.bio,
       (SELECT COUNT(*) FROM posts p WHERE p.user_id = u.user_id) AS posts,
       (SELECT COUNT(*) FROM likes l JOIN posts p ON p.post_id = l.post_id
         WHERE p.user_id = u.user_id) AS likes_received,
       (SELECT COUNT(*) FROM friendships f
         WHERE f.status = 'accepted' AND u.user_id IN (f.requester_id, f.receiver_id)) AS friends
FROM users u
WHERE u.username = 'alex_chen';

-- 6. Friends of user 7 (chris_wong)
SELECT u.user_id, u.username
FROM friendships f
JOIN users u ON u.user_id = CASE WHEN f.requester_id = 7 THEN f.receiver_id ELSE f.requester_id END
WHERE f.status = 'accepted' AND 7 IN (f.requester_id, f.receiver_id)
ORDER BY u.username;

-- 7. Friendships by status
SELECT status, COUNT(*) AS total
FROM friendships
GROUP BY status
ORDER BY status;

-- 8. Comments on post 1, oldest first
SELECT c.comment_id, u.username, c.content, c.created_at
FROM comments c
JOIN users u ON u.user_id = c.user_id
WHERE c.post_id = 1
ORDER BY c.created_at;

-- 9. Most active users (posts + comments)
SELECT username, posts, comments, posts + comments AS total
FROM (
  SELECT u.username,
         (SELECT COUNT(*) FROM posts p WHERE p.user_id = u.user_id) AS posts,
         (SELECT COUNT(*) FROM comments c WHERE c.user_id = u.user_id) AS comments
  FROM users u
) t
ORDER BY total DESC, username
LIMIT 5;

-- 10. Users without posts (subquery)
SELECT u.user_id, u.username
FROM users u
WHERE NOT EXISTS (SELECT 1 FROM posts p WHERE p.user_id = u.user_id)
ORDER BY u.username;

-- 11. Notifications per user, with unread count
SELECT u.username, COUNT(*) AS total,
       COUNT(*) FILTER (WHERE NOT n.is_read) AS unread
FROM notifications n
JOIN users u ON u.user_id = n.user_id
GROUP BY u.username
ORDER BY total DESC, u.username
LIMIT 5;

-- 12. Number of rows in each table
SELECT 'users' AS table_name, COUNT(*) AS row_count FROM users
UNION ALL SELECT 'posts', COUNT(*) FROM posts
UNION ALL SELECT 'comments', COUNT(*) FROM comments
UNION ALL SELECT 'likes', COUNT(*) FROM likes
UNION ALL SELECT 'friendships', COUNT(*) FROM friendships
UNION ALL SELECT 'notifications', COUNT(*) FROM notifications;
