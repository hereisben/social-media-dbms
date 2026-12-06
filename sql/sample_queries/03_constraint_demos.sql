-- Constraint demos. Each INSERT is SUPPOSED to fail: the error proves the database
-- blocks bad data, so nothing is saved. Run them one at a time.

-- Blank post: rejected by CHECK
INSERT INTO posts (user_id, content) VALUES (1, '   ');

-- Friending yourself: rejected by CHECK
INSERT INTO friendships (requester_id, receiver_id) VALUES (3, 3);

-- Reverse duplicate (12 -> 7 already exists): rejected by the unique pair index
INSERT INTO friendships (requester_id, receiver_id) VALUES (7, 12);

-- Invalid status: rejected by CHECK
INSERT INTO friendships (requester_id, receiver_id, status) VALUES (1, 20, 'blocked');

-- Post by a user who does not exist: rejected by FOREIGN KEY
INSERT INTO posts (user_id, content) VALUES (9999, 'Hello');

-- Duplicate username: rejected by UNIQUE
INSERT INTO users (username, email, password_hash)
VALUES ('alex_chen', 'someone.else@example.com', 'demo_hash');
