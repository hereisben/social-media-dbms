-- ON DELETE CASCADE demo. Deleting a post also deletes its comments; ROLLBACK undoes it.
-- Run all five statements together.

BEGIN;
SELECT COUNT(*) AS comments_before FROM comments WHERE post_id = 1;
DELETE FROM posts WHERE post_id = 1;
SELECT COUNT(*) AS comments_after FROM comments WHERE post_id = 1;
ROLLBACK;
