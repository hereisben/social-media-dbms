-- ON DELETE CASCADE demonstration.
-- Run only against a local, seeded social_media_test database.
-- Deleting a post also deletes its comments and likes.
-- ROLLBACK restores all deleted records.
-- Run the entire file together.

BEGIN;

SELECT COUNT(*) AS comments_before
FROM comments WHERE post_id = 17;

SELECT COUNT(*) AS likes_before
FROM likes WHERE post_id = 17;

DELETE FROM posts WHERE post_id = 17;

SELECT COUNT(*) AS comments_after
FROM comments WHERE post_id = 17;

SELECT COUNT(*) AS likes_after
FROM likes WHERE post_id = 17;

ROLLBACK;

-- Verify that the deleted records were restored.
SELECT COUNT(*) AS posts_restored
FROM posts WHERE post_id = 17;

SELECT COUNT(*) AS comments_restored
FROM comments WHERE post_id = 17;

SELECT COUNT(*) AS likes_restored
FROM likes WHERE post_id = 17;
