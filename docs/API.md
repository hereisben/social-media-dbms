# REST API Reference

Social Media Platform Database System — CS 157A

## 1. Overview

The backend provides a REST API built with Node.js, Express, and
PostgreSQL. It supports account management, posts, comments, likes,
friendships, notifications, and analytical reports.

Default base URL:

```text
http://localhost:5000
```

The API includes 40 functional endpoints across eight modules.
Two additional endpoints are available for server and database diagnostics.

## 2. Authentication

Register or log in to receive a JSON Web Token (JWT).

All functional endpoints require authentication except:

- `POST /api/auth/register`
- `POST /api/auth/login`

Include the token in authenticated requests:

```http
Authorization: Bearer <token>
```

Requests containing JSON bodies must include:

```http
Content-Type: application/json
```

Tokens use HS256 and expire after two hours.

The server checks that the authenticated account still exists.
Tokens belonging to deleted accounts are rejected.

Changing a password does not immediately revoke existing tokens.
Clients should discard their local token when logging out.

## 3. Request Conventions

### Identifiers

IDs are positive PostgreSQL INTEGER values between 1 and 2147483647.

Digit-only strings are also accepted by ID validation.

The authenticated user's identity is obtained from the JWT rather
than a user ID supplied in the request body.

### Pagination

Where supported:

| Parameter | Default | Valid range  |
| --------- | ------- | ------------ |
| limit     | 20      | 1–100        |
| offset    | 0       | 0–2147483647 |

Only the home feed supports both limit and offset.

Search results, friend suggestions, notifications, and ranking
reports support limit without offset.

### Text Validation

Text inputs are trimmed before validation unless otherwise specified.

| Field               | Requirement                                   |
| ------------------- | --------------------------------------------- |
| username            | 3–30 characters; letters, digits, underscores |
| email               | Valid email format; maximum 255 characters    |
| password            | Minimum length 8; maximum 72 UTF-8 bytes      |
| bio                 | Maximum 300 characters; empty string allowed  |
| post content        | 1–2000 characters                             |
| comment content     | 1–1000 characters                             |
| user search keyword | 1–300 characters                              |
| post search keyword | 1–2000 characters                             |

Password length and text length checks use JavaScript string length.
Password byte limits are measured using UTF-8 encoding.

Passwords are not trimmed.

Emails are normalized to lowercase. Usernames are case-sensitive.

Existing passwords submitted for login, password changes, or account
deletion must be nonempty and cannot exceed 72 UTF-8 bytes.

## 4. Response Conventions

Successful responses are JSON objects. Collection endpoints return
named arrays rather than a top-level array.

Example:

```json
{
  "posts": []
}
```

Successful write operations generally include a message:

```json
{
  "message": "Post created successfully",
  "post": {
    "post_id": 42,
    "user_id": 7,
    "content": "Hello, everyone!",
    "created_at": "2026-11-25T18:00:00.000Z"
  }
}
```

Response fields vary by endpoint. A post returned by the search endpoint,
for example, contains fewer fields than a post returned by the home feed.

Examples in this document use illustrative IDs and values.

### Error Responses

Application-handled errors follow this structure:

```json
{
  "message": "Post not found"
}
```

| Status | Meaning                                                     |
| ------ | ----------------------------------------------------------- |
| 200    | Successful request                                          |
| 201    | Resource created                                            |
| 400    | Invalid or missing input                                    |
| 401    | Missing or invalid authentication, or incorrect credentials |
| 404    | Resource not found or inaccessible to the current user      |
| 409    | Duplicate resource or conflicting account state             |
| 500    | Internal server or database error                           |

Authentication failures may return:

- Authentication required
- Invalid or expired token
- Invalid token
- Account no longer exists

Protected endpoints may return 401 or 500 in addition to the
endpoint-specific errors listed below.

Ownership failures generally return 404 rather than 403.

Malformed JSON and unmatched routes may use Express's default error
response format instead of the application JSON error structure.

## 5. Endpoint Index

### Authentication

| Method | Endpoint           | Authentication |
| ------ | ------------------ | -------------- |
| POST   | /api/auth/register | No             |
| POST   | /api/auth/login    | No             |
| GET    | /api/auth/me       | Yes            |

### Users

| Method | Endpoint               |
| ------ | ---------------------- |
| GET    | /api/users/search      |
| GET    | /api/users/:id         |
| PATCH  | /api/users/me          |
| PATCH  | /api/users/me/password |
| DELETE | /api/users/me          |

### Posts

| Method | Endpoint                |
| ------ | ----------------------- |
| GET    | /api/posts              |
| GET    | /api/posts/search       |
| GET    | /api/posts/user/:userId |
| GET    | /api/posts/:id          |
| POST   | /api/posts              |
| PATCH  | /api/posts/:id          |
| DELETE | /api/posts/:id          |

### Comments

| Method | Endpoint                   |
| ------ | -------------------------- |
| GET    | /api/comments/post/:postId |
| POST   | /api/comments              |
| PATCH  | /api/comments/:id          |
| DELETE | /api/comments/:id          |

### Likes

| Method | Endpoint           |
| ------ | ------------------ |
| GET    | /api/likes/:postId |
| POST   | /api/likes/:postId |
| DELETE | /api/likes/:postId |

### Friendships

| Method | Endpoint                         |
| ------ | -------------------------------- |
| GET    | /api/friendships                 |
| GET    | /api/friendships/incoming        |
| GET    | /api/friendships/outgoing        |
| GET    | /api/friendships/suggestions     |
| GET    | /api/friendships/status/:userId  |
| POST   | /api/friendships/:userId         |
| PATCH  | /api/friendships/:userId/accept  |
| PATCH  | /api/friendships/:userId/decline |
| DELETE | /api/friendships/:userId         |

### Notifications

| Method | Endpoint                        |
| ------ | ------------------------------- |
| GET    | /api/notifications              |
| GET    | /api/notifications/unread-count |
| PATCH  | /api/notifications/read-all     |
| PATCH  | /api/notifications/:id/read     |
| DELETE | /api/notifications/read         |
| DELETE | /api/notifications/:id          |

### Reports

| Method | Endpoint                         |
| ------ | -------------------------------- |
| GET    | /api/reports/top-posts           |
| GET    | /api/reports/active-users        |
| GET    | /api/reports/users-without-posts |

## 6. Authentication Endpoints

### POST /api/auth/register

Creates an account and returns an authentication token.

Authentication: Not required.

Request body:

```json
{
  "username": "alice",
  "email": "alice@example.com",
  "password": "DemoPass123!",
  "bio": "Computer science student"
}
```

The bio field is optional and defaults to an empty string.

Response: 201 Created

```json
{
  "message": "Account created successfully",
  "user": {
    "user_id": 21,
    "username": "alice",
    "email": "alice@example.com",
    "bio": "Computer science student",
    "created_at": "2026-11-25T18:00:00.000Z"
  },
  "token": "<jwt>"
}
```

Errors:

- 400: Invalid registration data.
- 409: Username or email already exists.

Passwords are hashed with bcrypt using cost factor 12.
Password hashes are not included in the response.

### POST /api/auth/login

Authenticates an existing account.

Authentication: Not required.

Request body:

```json
{
  "identifier": "alice@example.com",
  "password": "DemoPass123!"
}
```

The identifier may be a username or email address.
Its maximum length after trimming is 255 characters.

Response: 200 OK

```json
{
  "message": "Login successful",
  "user": {
    "user_id": 21,
    "username": "alice",
    "email": "alice@example.com"
  },
  "token": "<jwt>"
}
```

Errors:

- 400: Missing or invalid identifier or password.
- 401: Invalid credentials.

Email identifiers are case-insensitive after normalization.
Username identifiers are case-sensitive.

Seed accounts with placeholder password hashes cannot authenticate.

### GET /api/auth/me

Retrieves the authenticated user's profile.

Response: 200 OK

```json
{
  "user": {
    "user_id": 21,
    "username": "alice",
    "bio": "Computer science student",
    "created_at": "2026-11-25T18:00:00.000Z",
    "post_count": 3,
    "friend_count": 2,
    "likes_received": 5
  }
}
```

The response does not include email or password information.

## 7. User Endpoints

### GET /api/users/search

Searches usernames and bios using case-insensitive matching.

Query parameters:

| Parameter | Required | Description               |
| --------- | -------- | ------------------------- |
| q         | Yes      | Search keyword            |
| limit     | No       | Maximum number of results |

Example:

```http
GET /api/users/search?q=database&limit=10
```

Response: 200 OK

```json
{
  "users": [
    {
      "user_id": 5,
      "username": "bob",
      "bio": "Interested in database systems"
    }
  ]
}
```

Results are ordered by username ascending.

The search uses PostgreSQL ILIKE. The percent and underscore
characters retain their SQL pattern-matching behavior.

Errors:

- 400: Invalid search parameters.

### GET /api/users/:id

Retrieves a user's public profile.

Example:

```http
GET /api/users/5
```

Response: 200 OK

```json
{
  "user": {
    "user_id": 5,
    "username": "bob",
    "bio": "Interested in database systems",
    "created_at": "2026-11-01T10:00:00.000Z",
    "post_count": 4,
    "friend_count": 3,
    "likes_received": 8
  }
}
```

Only accepted friendships contribute to friend_count.

Errors:

- 400: Invalid user ID.
- 404: User not found.

### PATCH /api/users/me

Updates the authenticated user's email or bio.

Request body:

```json
{
  "email": "alice.new@example.com",
  "bio": "Updated profile"
}
```

Both fields are optional, but at least one must be provided.

Omitted fields remain unchanged.
An empty bio is allowed. Explicit null values are invalid.

Response: 200 OK

```json
{
  "message": "Profile updated successfully",
  "user": {
    "user_id": 21,
    "username": "alice",
    "email": "alice.new@example.com",
    "bio": "Updated profile"
  }
}
```

Errors:

- 400: No profile fields provided or invalid input.
- 404: User not found.
- 409: Email already exists.

Username changes are not supported by this endpoint.

### PATCH /api/users/me/password

Changes the authenticated user's password.

Request body:

```json
{
  "currentPassword": "DemoPass123!",
  "newPassword": "NewPassword456!"
}
```

The current password must be correct.
The new password must differ from the current password.

Response: 200 OK

```json
{
  "message": "Password changed successfully"
}
```

Errors:

- 400: Invalid password data or unchanged password.
- 401: Incorrect current password.
- 404: User not found.
- 409: Account changed. Please try again.

The database update checks that the verified password hash has
not changed before replacing it.

### DELETE /api/users/me

Permanently deletes the authenticated user's account.

Request body:

```json
{
  "password": "DemoPass123!"
}
```

Response: 200 OK

```json
{
  "message": "Account deleted successfully"
}
```

Errors:

- 400: Password is missing or invalid.
- 401: Incorrect password.
- 404: User not found.
- 409: Account changed. Please try again.

Account deletion cascades to dependent posts, comments, likes,
friendships, and notifications owned by the deleted account.

Deleting the user's posts also removes comments and likes
associated with those posts.

The client must discard its authentication token after deletion.

## 8. Post Endpoints

### GET /api/posts

Retrieves the home feed.

Posts from all users are included, regardless of friendship status.

Query parameters:

| Parameter | Required | Default |
| --------- | -------- | ------- |
| limit     | No       | 20      |
| offset    | No       | 0       |

Example:

```http
GET /api/posts?limit=20&offset=0
```

Response: 200 OK

```json
{
  "posts": [
    {
      "post_id": 42,
      "content": "Hello, everyone!",
      "created_at": "2026-11-25T18:00:00.000Z",
      "user_id": 21,
      "username": "alice",
      "like_count": 5,
      "comment_count": 2,
      "liked_by_me": true
    }
  ]
}
```

Posts are ordered by created_at descending, followed by post_id
descending.

The liked_by_me field indicates whether the authenticated user
has liked the post.

Errors:

- 400: Invalid pagination parameters.

### GET /api/posts/search

Searches post content using case-insensitive matching.

Query parameters:

| Parameter | Required | Description               |
| --------- | -------- | ------------------------- |
| q         | Yes      | Search keyword            |
| limit     | No       | Maximum number of results |

Example:

```http
GET /api/posts/search?q=database&limit=10
```

Response: 200 OK

```json
{
  "posts": [
    {
      "post_id": 42,
      "content": "Database study group",
      "created_at": "2026-11-25T18:00:00.000Z",
      "username": "alice"
    }
  ]
}
```

Results are ordered by created_at descending.

Search results do not include user_id, like_count, comment_count,
or liked_by_me.

The search uses PostgreSQL ILIKE, including its wildcard behavior.

Errors:

- 400: Invalid search parameters.

### GET /api/posts/user/:userId

Retrieves all posts belonging to a specific user.

Response: 200 OK

```json
{
  "posts": [
    {
      "post_id": 42,
      "content": "Database study group",
      "created_at": "2026-11-25T18:00:00.000Z",
      "like_count": 5,
      "comment_count": 2
    }
  ]
}
```

Posts are ordered by created_at descending.

This endpoint does not include username, user_id, or liked_by_me.
An existing user without posts returns an empty array.

Errors:

- 400: Invalid user ID.
- 404: User not found.

### GET /api/posts/:id

Retrieves a single post with its author and engagement information.

Response: 200 OK

```json
{
  "post": {
    "post_id": 42,
    "content": "Database study group",
    "created_at": "2026-11-25T18:00:00.000Z",
    "user_id": 21,
    "username": "alice",
    "like_count": 5,
    "comment_count": 2,
    "liked_by_me": true
  }
}
```

Errors:

- 400: Invalid post ID.
- 404: Post not found.

### POST /api/posts

Creates a post owned by the authenticated user.

Request body:

```json
{
  "content": "Database study group"
}
```

Response: 201 Created

```json
{
  "message": "Post created successfully",
  "post": {
    "post_id": 42,
    "user_id": 21,
    "content": "Database study group",
    "created_at": "2026-11-25T18:00:00.000Z"
  }
}
```

Errors:

- 400: Invalid post content.

### PATCH /api/posts/:id

Updates an existing post.

Only the post owner may perform this operation.

Request body:

```json
{
  "content": "Updated study group announcement"
}
```

Response: 200 OK

```json
{
  "message": "Post updated successfully",
  "post": {
    "post_id": 42,
    "content": "Updated study group announcement",
    "created_at": "2026-11-25T18:00:00.000Z"
  }
}
```

Errors:

- 400: Invalid post ID or content.
- 404: Post not found or access denied.

### DELETE /api/posts/:id

Deletes an existing post.

Only the post owner may perform this operation.

Response: 200 OK

```json
{
  "message": "Post deleted successfully"
}
```

Associated comments and likes are deleted through foreign key
cascade rules.

Previously generated notifications are not removed by post deletion.

Errors:

- 400: Invalid post ID.
- 404: Post not found or access denied.

## 9. Comment Endpoints

### GET /api/comments/post/:postId

Retrieves all comments associated with a post.

Response: 200 OK

```json
{
  "comments": [
    {
      "comment_id": 12,
      "content": "I am interested!",
      "created_at": "2026-11-25T18:05:00.000Z",
      "user_id": 5,
      "username": "bob"
    }
  ]
}
```

Comments are ordered by created_at ascending, followed by comment_id
ascending.

An existing post without comments returns an empty array.

Errors:

- 400: Invalid post ID.
- 404: Post not found.

### POST /api/comments

Creates a comment on a post.

Request body:

```json
{
  "post_id": 42,
  "content": "I am interested!"
}
```

Response: 201 Created

```json
{
  "message": "Comment created successfully",
  "comment": {
    "comment_id": 12,
    "post_id": 42,
    "user_id": 5,
    "content": "I am interested!",
    "created_at": "2026-11-25T18:05:00.000Z"
  }
}
```

The post owner receives a comment notification unless the
comment author is also the post owner.

Errors:

- 400: Invalid post ID or comment content.
- 404: Post or user not found.

### PATCH /api/comments/:id

Updates a comment.

Only the comment author may edit it.

Request body:

```json
{
  "content": "Updated comment"
}
```

Response: 200 OK

```json
{
  "message": "Comment updated successfully",
  "comment": {
    "comment_id": 12,
    "content": "Updated comment"
  }
}
```

Editing a comment does not generate another notification.

Errors:

- 400: Invalid comment ID or content.
- 404: Comment not found or access denied.

### DELETE /api/comments/:id

Deletes a comment.

The comment author or the owner of the associated post may delete it.

Response: 200 OK

```json
{
  "message": "Comment deleted successfully"
}
```

Existing notifications are retained.

Errors:

- 400: Invalid comment ID.
- 404: Comment not found or access denied.

## 10. Like Endpoints

### GET /api/likes/:postId

Retrieves users who have liked a post.

Response: 200 OK

```json
{
  "likers": [
    {
      "user_id": 5,
      "username": "bob",
      "created_at": "2026-11-25T18:10:00.000Z"
    }
  ]
}
```

Results are ordered by like creation time descending.

Errors:

- 400: Invalid post ID.
- 404: Post not found.

### POST /api/likes/:postId

Likes a post as the authenticated user.

No request body is required.

Response for a new like: 201 Created

```json
{
  "message": "Post liked successfully",
  "liked": true,
  "changed": true
}
```

Response when the post is already liked: 200 OK

```json
{
  "message": "Post already liked",
  "liked": true,
  "changed": false
}
```

A newly created like generates a notification for the post owner,
unless the authenticated user owns the post.

Duplicate likes do not generate additional notifications.

Errors:

- 400: Invalid post ID.
- 404: Post or user not found.

### DELETE /api/likes/:postId

Removes the authenticated user's like from a post.

No request body is required.

Response when a like is removed: 200 OK

```json
{
  "message": "Post unliked successfully",
  "liked": false,
  "changed": true
}
```

Response when the post is already unliked: 200 OK

```json
{
  "message": "Post already unliked",
  "liked": false,
  "changed": false
}
```

Removing a like does not delete previously generated notifications.

Errors:

- 400: Invalid post ID.
- 404: Post not found.

## 11. Friendship Endpoints

A friendship connects two users and has one of three statuses:

- pending
- accepted
- declined

Only one relationship may exist between a pair of users,
regardless of request direction.

Self-friendships are not allowed.

### GET /api/friendships

Retrieves the authenticated user's accepted friends.

Response: 200 OK

```json
{
  "friends": [
    {
      "user_id": 5,
      "username": "bob",
      "bio": "Computer science student",
      "friends_since": "2026-11-20T10:00:00.000Z"
    }
  ]
}
```

Results are ordered by username ascending.

The friends_since field represents the original request timestamp,
not the time at which the request was accepted.

### GET /api/friendships/incoming

Retrieves pending requests received by the authenticated user.

Response: 200 OK

```json
{
  "requests": [
    {
      "user_id": 7,
      "username": "charlie",
      "requested_at": "2026-11-25T10:00:00.000Z"
    }
  ]
}
```

The user_id identifies the requester.

Results are ordered by requested_at descending.

### GET /api/friendships/outgoing

Retrieves pending requests sent by the authenticated user.

Response: 200 OK

```json
{
  "requests": [
    {
      "user_id": 8,
      "username": "david",
      "requested_at": "2026-11-25T11:00:00.000Z"
    }
  ]
}
```

The user_id identifies the receiver.

Results are ordered by requested_at descending.

### GET /api/friendships/suggestions

Retrieves friend-of-friend recommendations.

Query parameters:

| Parameter | Required | Default |
| --------- | -------- | ------- |
| limit     | No       | 20      |

Response: 200 OK

```json
{
  "suggestions": [
    {
      "user_id": 9,
      "username": "emma",
      "mutual_friends": 2
    }
  ]
}
```

Suggestions are based on accepted friendships and ranked by mutual
friend count descending, followed by username ascending.

The current user and users with any existing relationship are excluded,
including pending, accepted, and declined relationships.

Errors:

- 400: Invalid limit.

### GET /api/friendships/status/:userId

Retrieves the relationship between the authenticated user and
another user.

Response when a relationship exists: 200 OK

```json
{
  "relationship": {
    "requester_id": 21,
    "receiver_id": 5,
    "status": "pending",
    "direction": "outgoing"
  }
}
```

Direction is relative to the authenticated user:

- outgoing: The current user is the original requester.
- incoming: The current user is the original receiver.

Direction remains based on the original request, even after acceptance
or rejection.

Response when no relationship exists:

```json
{
  "relationship": null
}
```

Errors:

- 400: Invalid user ID or self-relationship.
- 404: User not found.

### POST /api/friendships/:userId

Sends a friend request to another user.

The path parameter identifies the receiver.

No request body is required.

Response: 201 Created

```json
{
  "message": "Friend request sent successfully",
  "relationship": {
    "requester_id": 21,
    "receiver_id": 5,
    "status": "pending",
    "requested_at": "2026-11-25T12:00:00.000Z"
  }
}
```

The receiver receives a friend_request notification.

Errors:

- 400: Invalid user ID or self-request.
- 404: User not found.
- 409: Friendship already exists.

A declined relationship must be removed before another request can
be sent between the same pair of users.

### PATCH /api/friendships/:userId/accept

Accepts an incoming pending friend request.

The path parameter identifies the original requester.

Only the receiver can accept the request.

Response: 200 OK

```json
{
  "message": "Friend request accepted successfully",
  "relationship": {
    "requester_id": 5,
    "receiver_id": 21,
    "status": "accepted"
  }
}
```

The original requester receives a friend_accepted notification.

Errors:

- 400: Invalid user ID or self-request.
- 404: Pending incoming friend request not found.

### PATCH /api/friendships/:userId/decline

Declines an incoming pending friend request.

The path parameter identifies the original requester.

Only the receiver can decline the request.

Response: 200 OK

```json
{
  "message": "Friend request declined successfully",
  "relationship": {
    "requester_id": 5,
    "receiver_id": 21,
    "status": "declined"
  }
}
```

Declining a request does not generate a notification.

Errors:

- 400: Invalid user ID or self-request.
- 404: Pending incoming friend request not found.

### DELETE /api/friendships/:userId

Removes a relationship involving the authenticated user.

Either participant may remove the relationship, regardless of its
current status.

This endpoint supports unfriending, canceling pending requests,
and clearing declined relationships.

Response: 200 OK

```json
{
  "message": "Friendship removed successfully",
  "relationship": null
}
```

Existing notifications are retained.

Errors:

- 400: Invalid user ID or self-relationship.
- 404: Friendship not found.

## 12. Notification Endpoints

Notifications are private to their recipients.

Supported notification types:

| Type            | Trigger                                |
| --------------- | -------------------------------------- |
| friend_request  | Incoming friend request                |
| friend_accepted | Sent request accepted                  |
| like            | Another user likes an owned post       |
| comment         | Another user comments on an owned post |

Notification creation is handled by the corresponding SQL statements.

### GET /api/notifications

Retrieves the authenticated user's notifications.

Query parameters:

| Parameter | Required | Default |
| --------- | -------- | ------- |
| limit     | No       | 20      |

Response: 200 OK

```json
{
  "notifications": [
    {
      "notification_id": 15,
      "type": "comment",
      "message": "bob commented on your post",
      "is_read": false,
      "created_at": "2026-11-25T18:05:00.000Z"
    }
  ]
}
```

Results are ordered by created_at descending, followed by
notification_id descending.

Errors:

- 400: Invalid limit.

### GET /api/notifications/unread-count

Returns the total number of unread notifications.

The count is independent of the notification list limit.

Response: 200 OK

```json
{
  "unread": 3
}
```

### PATCH /api/notifications/read-all

Marks all unread notifications belonging to the authenticated user
as read.

Response: 200 OK

```json
{
  "message": "All notifications marked as read",
  "updated_count": 3
}
```

The updated_count field is zero when no unread notifications exist.

### PATCH /api/notifications/:id/read

Marks one notification as read.

Only the notification recipient may perform this operation.

Response: 200 OK

```json
{
  "message": "Notification marked as read",
  "notification_id": 15,
  "is_read": true
}
```

Marking an already-read notification as read also returns 200.

Errors:

- 400: Invalid notification ID.
- 404: Notification not found or not owned by the current user.

### DELETE /api/notifications/read

Deletes all read notifications belonging to the authenticated user.

Unread notifications are retained.

Response: 200 OK

```json
{
  "message": "Read notifications cleared successfully",
  "deleted_count": 4
}
```

The deleted_count field is zero when no read notifications exist.

### DELETE /api/notifications/:id

Deletes one notification owned by the authenticated user.

Response: 200 OK

```json
{
  "message": "Notification deleted successfully",
  "notification_id": 15
}
```

Errors:

- 400: Invalid notification ID.
- 404: Notification not found or not owned by the current user.

Deleting notifications does not delete their associated source
posts, comments, likes, or friendships.

## 13. Report Endpoints

Reports are read-only and available to all authenticated users.

They summarize global platform data rather than data belonging
only to the authenticated user.

### GET /api/reports/top-posts

Ranks posts by their number of likes.

Query parameters:

| Parameter | Required | Default |
| --------- | -------- | ------- |
| limit     | No       | 20      |

Response: 200 OK

```json
{
  "posts": [
    {
      "post_id": 42,
      "content": "Database study group",
      "username": "alice",
      "like_count": 5
    }
  ]
}
```

Results are ordered by like_count descending, followed by post_id
ascending.

Posts with zero likes are eligible for inclusion.

Errors:

- 400: Invalid limit.

### GET /api/reports/active-users

Ranks users by their total number of posts and comments.

Query parameters:

| Parameter | Required | Default |
| --------- | -------- | ------- |
| limit     | No       | 20      |

Response: 200 OK

```json
{
  "users": [
    {
      "user_id": 21,
      "username": "alice",
      "posts": 3,
      "comments": 5,
      "activity": 8
    }
  ]
}
```

Activity is calculated as:

```text
activity = posts + comments
```

Likes, friendships, and notifications do not contribute to activity.

Results are ordered by activity descending, followed by username
ascending.

Users with zero activity are eligible for inclusion.

Errors:

- 400: Invalid limit.

### GET /api/reports/users-without-posts

Retrieves all users who currently have no posts.

Response: 200 OK

```json
{
  "users": [
    {
      "user_id": 9,
      "username": "emma"
    }
  ]
}
```

Users may still have comments, likes, or friendships.

A user who deletes all existing posts becomes eligible for this report.

Results are ordered by username ascending.

This endpoint does not support pagination.

## 14. Diagnostic Endpoints

### GET /

Checks whether the Express server is running.

Authentication: Not required.

Response: 200 OK

```json
{
  "message": "Social Media API is running"
}
```

### GET /api/db-test

Checks database connectivity and returns connection information.

Authentication: Not required.

Available only outside production mode.

Response: 200 OK

```json
{
  "message": "PostgreSQL connected successfully",
  "currentTime": "2026-11-25T18:00:00.000Z",
  "dbUser": "social_media_app",
  "dbName": "social_media_test"
}
```

In production mode, the endpoint returns 404:

```json
{
  "message": "Not found"
}
```

A database connection failure returns 500.

Integration tests use this endpoint to verify that the running
server is connected to the test database.

## 15. Authorization Summary

| Operation                        | Authorized user                          |
| -------------------------------- | ---------------------------------------- |
| View public profiles and posts   | Any authenticated user                   |
| Search users and posts           | Any authenticated user                   |
| Update profile                   | Account owner                            |
| Change password                  | Account owner with current password      |
| Delete account                   | Account owner with password              |
| Create post                      | Authenticated user                       |
| Edit or delete post              | Post owner                               |
| Create comment                   | Authenticated user                       |
| Edit comment                     | Comment author                           |
| Delete comment                   | Comment author or post owner             |
| Like or unlike post              | Authenticated user, acting as themselves |
| Accept or decline friend request | Receiver of pending request              |
| Remove friendship                | Either participant                       |
| Access or modify notifications   | Notification recipient                   |
| View reports                     | Any authenticated user                   |

## 16. Frontend Integration

The default browser origins permitted by CORS are:

```text
http://localhost:5173
http://127.0.0.1:5173
```

Additional origins may be configured using the CORS_ORIGIN
environment variable.

### Example Request

```javascript
const response = await fetch(
  "http://localhost:5000/api/posts?limit=20&offset=0",
  {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  },
);

const data = await response.json();

if (!response.ok) {
  throw new Error(data.message || "Request failed");
}

console.log(data.posts);
```

### Client Considerations

- Store and send the JWT for authenticated requests.
- Return users to the login page when their session becomes invalid.
- Handle incorrect-password responses separately from expired sessions.
- Do not assume that every endpoint returns the same resource fields.
- Use the post details endpoint when complete post information is needed.
- Use liked and changed to interpret like and unlike responses.
- Use relationship.status and relationship.direction to determine
  available friendship actions.
- Handle relationship: null as the absence of a relationship.
- Refresh affected lists and counters after successful write operations.
- Include a JSON body when deleting an account.
- Handle empty result arrays as successful responses.

The current user's email is returned during registration, login,
and profile updates, but not by the authenticated profile endpoint.
The frontend may retain the email returned by those operations for
account settings during the current session.

## 17. Testing

Run the complete backend test suite from the backend directory:

```bash
npm test
```

The Express server must be running in a separate terminal and
connected to the social_media_test database.

| Test suite     | Command                    | Verified checks |
| -------------- | -------------------------- | --------------- |
| SQL            | npm run test:sql           | 76              |
| Authentication | npm run test:auth          | 62              |
| Validation     | npm run test:validation    | 20              |
| Users          | npm run test:users         | 53              |
| Posts          | npm run test:posts         | 70              |
| Comments       | npm run test:comments      | 49              |
| Likes          | npm run test:likes         | 40              |
| Friendships    | npm run test:friendships   | 90              |
| Notifications  | npm run test:notifications | 60              |
| Reports        | npm run test:reports       | 40              |
| Total          | npm test                   | 560             |

The SQL suite includes 75 query tests and one final record-count
verification.

The suites run sequentially and use temporary test data.
Database checks verify that original record counts are preserved
after cleanup.

The complete regression suite passed with exit code 0.

## 18. Implementation Notes

- All application SQL queries use parameterized statements.
- Passwords are stored as bcrypt hashes.
- JWT configuration is validated at server startup.
- Ownership restrictions are enforced by the backend and SQL queries.
- Foreign key cascade rules maintain dependent database records.
- Comment, like, and friendship notification creation uses SQL
  common table expressions.
- Analytical reports use aggregation, joins, correlated subqueries,
  and NOT EXISTS.
- Some collection endpoints return all matching records without
  pagination.
- Existing JWTs remain valid until expiration after password changes.
- Large-scale performance and concurrent request behavior have not
  been comprehensively tested.
