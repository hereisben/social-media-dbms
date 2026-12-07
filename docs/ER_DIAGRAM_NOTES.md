# ER Diagram Notes

These notes explain how the team ER diagram maps to the tables in `sql/create_schema.sql`.

## Tables

| ER diagram | Table | Primary key |
|---|---|---|
| User | users | user_id |
| Post | posts | post_id |
| Comment | comments | comment_id |
| Likes (M:N) | likes | (user_id, post_id) |
| Friends (M:N) | friendships | (requester_id, receiver_id) |
| Notification | notifications | notification_id |

## Relationships and cardinalities

- users to posts: one-to-many. Each post has exactly one author (posts.user_id is NOT NULL).
- posts to comments: one-to-many.
- users to comments: one-to-many.
- users to notifications: one-to-many.
- users to posts through likes: many-to-many. A user can like many posts, and a post can be liked by many users, so the likes table holds one row per user and post pair.
- users to users through friendships: many-to-many. The original team ER diagram shows one Friends relationship with two roles: requester and receiver. In the relational schema, friendships.requester_id and friendships.receiver_id each reference users.user_id. Our presentation's ER diagram shows these as two separate one-to-many relationships from users to friendships, one for each role.

On each relationship, the parent side is mandatory (every post has an author) and the child side is optional (a user may have zero posts).

## Integrity rules

- A user can like a post only once, because (user_id, post_id) is the primary key of likes.
- A person cannot send a friend request to themselves (CHECK requester_id <> receiver_id).
- There is only one friendship record per pair of users, in either direction, because of a unique index on LEAST(requester_id, receiver_id) and GREATEST(requester_id, receiver_id).
- Deleting a post also deletes its comments and likes (ON DELETE CASCADE). Deleting a user cascades to related records through foreign keys defined with ON DELETE CASCADE.

## Normalization

The schema follows BCNF under the project's rules. For every nontrivial functional dependency, the determinant is a superkey, which helps reduce data redundancy and prevent update anomalies.
