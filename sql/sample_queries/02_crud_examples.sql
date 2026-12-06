-- Sample CRUD queries. Everything runs in one transaction that ends in ROLLBACK,
-- so the database is left unchanged. Run the whole file at once.

BEGIN;

-- CREATE: add a user, then a post by that user
INSERT INTO users (username, email, password_hash, bio)
VALUES ('demo_user', 'demo.user@example.com', 'demo_hash_demo_user', 'Created by the sample query.')
RETURNING user_id, username, created_at;

INSERT INTO posts (user_id, content)
SELECT user_id, 'Hello from the sample query!'
FROM users
WHERE username = 'demo_user'
RETURNING post_id, user_id, content;

-- READ: the new post with its author
SELECT p.post_id, u.username, p.content, p.created_at
FROM posts p
JOIN users u ON u.user_id = p.user_id
WHERE u.username = 'demo_user';

-- UPDATE: edit the post
UPDATE posts
SET content = 'Edited by the sample query.'
WHERE user_id = (SELECT user_id FROM users WHERE username = 'demo_user')
RETURNING post_id, content;

-- DELETE: remove the user; ON DELETE CASCADE removes the post too
DELETE FROM users
WHERE username = 'demo_user'
RETURNING user_id, username;

SELECT COUNT(*) AS demo_posts_left
FROM posts
WHERE content = 'Edited by the sample query.';

ROLLBACK;
