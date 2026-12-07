# Demo Walkthrough

In our CS 157A presentation, we used the app to create, edit, and delete one study-group post. We used pgAdmin to check what changed in PostgreSQL after each action.

Make sure the application and pgAdmin are connected to the same PostgreSQL database. Only create, update, and delete disposable demo records.

## 1. Sign in

Sign in to the app with the demo account. The backend checks the password against its stored bcrypt hash and returns a token (JWT) that identifies the signed-in user.

## 2. Display existing posts

Run this query in pgAdmin. Compare the first row with the newest post in the app's feed.

```sql
SELECT post_id, content
FROM posts
ORDER BY created_at DESC, post_id DESC
LIMIT 3;
```

## 3. Create a post

In the app, publish a post announcing a 4 PM study-group meeting. The backend runs the following SQL, supplying the signed-in user's ID as `$1` and the post text as `$2`:

```sql
INSERT INTO posts (user_id, content)
VALUES ($1, $2)
RETURNING post_id, user_id, content, created_at;
```

Run the SELECT from step 2 again. Find the 4 PM post and write down its `post_id`. Use that same ID for the next two checks.

## 4. Update the meeting time

In the app, edit the post, change 4 PM to 5 PM, and save. The backend supplies the post ID as `$1`, the signed-in user's ID as `$2`, and the revised text as `$3`:

```sql
UPDATE posts SET content = $3
WHERE post_id = $1 AND user_id = $2
RETURNING post_id, content, created_at;
```

In pgAdmin, run the lookup below. Replace the example ID `23` with the ID you recorded in step 3. You should see the same post ID with the new 5 PM meeting time.

```sql
SELECT post_id, content
FROM posts
WHERE post_id = 23;
```

## 5. Delete the demo post

In the app, delete the study-group post you just edited. The backend checks both the post ID and the signed-in user's ID when it runs:

```sql
DELETE FROM posts
WHERE post_id = $1 AND user_id = $2
RETURNING post_id;
```

Run the lookup from step 4 again using the same post ID. It should now return zero rows.

## 6. Rank posts by likes

Run the custom query from our presentation in pgAdmin. It shows up to three posts with at least two likes, ranked from most to fewest likes.

```sql
SELECT p.post_id, u.username,
       COUNT(l.user_id) AS likes
FROM posts p JOIN users u USING (user_id)
JOIN likes l ON l.post_id = p.post_id
GROUP BY p.post_id, u.username
HAVING COUNT(l.user_id) >= 2
ORDER BY likes DESC, p.post_id
LIMIT 3;
```

If two posts have the same number of likes, the lower post ID comes first. The results depend on the data in the database when the query runs.
