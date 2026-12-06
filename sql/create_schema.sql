-- Social Media Platform: database schema (PostgreSQL)
-- CS 157A | Ben Nguyen, Khai H Nguyen, Updesh Sachdeva
-- Built from the team ER diagram (ER_Diagram.draw_main.png).
--
-- ER diagram -> tables:
--   User          -> users
--   Post          -> posts          (Creates merged in as posts.user_id)
--   Comment       -> comments       (Writes merged in as comments.user_id, Has as comments.post_id)
--   Notification  -> notifications  (Receives merged in as notifications.user_id)
--   Likes  (M:N)  -> likes
--   Friends (M:N) -> friendships    (requester / receiver roles)
--
-- Every column is NOT NULL. Deleting a user deletes everything that
-- belongs to them: posts, comments, likes, friendships and notifications.
-- Deleting a post deletes its comments and likes.

DROP TABLE IF EXISTS notifications, friendships, likes, comments, posts, users CASCADE;

CREATE TABLE users (
    user_id       SERIAL       PRIMARY KEY,
    username      VARCHAR(30)  NOT NULL UNIQUE,
    email         VARCHAR(255) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    bio           VARCHAR(300) NOT NULL DEFAULT '',
    created_at    TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE posts (
    post_id    SERIAL        PRIMARY KEY,
    user_id    INT           NOT NULL REFERENCES users (user_id) ON DELETE CASCADE,
    content    VARCHAR(2000) NOT NULL CHECK (length(trim(content)) > 0),
    created_at TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE comments (
    comment_id SERIAL        PRIMARY KEY,
    post_id    INT           NOT NULL REFERENCES posts (post_id) ON DELETE CASCADE,
    user_id    INT           NOT NULL REFERENCES users (user_id) ON DELETE CASCADE,
    content    VARCHAR(1000) NOT NULL CHECK (length(trim(content)) > 0),
    created_at TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE likes (
    user_id    INT       NOT NULL REFERENCES users (user_id) ON DELETE CASCADE,
    post_id    INT       NOT NULL REFERENCES posts (post_id) ON DELETE CASCADE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, post_id)
);

CREATE TABLE friendships (
    requester_id INT         NOT NULL REFERENCES users (user_id) ON DELETE CASCADE,
    receiver_id  INT         NOT NULL REFERENCES users (user_id) ON DELETE CASCADE,
    status       VARCHAR(10) NOT NULL DEFAULT 'pending'
                 CHECK (status IN ('pending', 'accepted', 'declined')),
    requested_at TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (requester_id, receiver_id),
    CHECK (requester_id <> receiver_id)
);

-- One friendship per pair of users, whichever of them sent the request
-- (stops A->B and B->A from both existing).
CREATE UNIQUE INDEX friendships_one_per_pair
    ON friendships (LEAST(requester_id, receiver_id), GREATEST(requester_id, receiver_id));

CREATE TABLE notifications (
    notification_id SERIAL       PRIMARY KEY,
    user_id         INT          NOT NULL REFERENCES users (user_id) ON DELETE CASCADE,
    type            VARCHAR(20)  NOT NULL
                    CHECK (type IN ('friend_request', 'friend_accepted', 'like', 'comment')),
    message         VARCHAR(255) NOT NULL,
    is_read         BOOLEAN      NOT NULL DEFAULT FALSE,
    created_at      TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Indexes for the common lookups (feed, a post's comments, a user's notifications).
CREATE INDEX posts_created_at_idx         ON posts (created_at DESC);
CREATE INDEX posts_user_idx               ON posts (user_id);
CREATE INDEX comments_post_idx            ON comments (post_id);
CREATE INDEX comments_user_idx            ON comments (user_id);
CREATE INDEX likes_post_idx               ON likes (post_id);
CREATE INDEX friendships_receiver_idx     ON friendships (receiver_id);
CREATE INDEX notifications_user_idx       ON notifications (user_id, is_read);
