import { ApiError } from "../api/client.js";

export const FEED_PAGE_SIZE = 20;

const MAX_ID = 2147483647;

function isValidId(value) {
  return (
    Number.isInteger(value) &&
    value > 0 &&
    value <= MAX_ID
  );
}

function isValidCount(value) {
  return (
    Number.isInteger(value) &&
    value >= 0
  );
}

export function isValidFeedPost(post) {
  return (
    Boolean(post) &&
    typeof post === "object" &&
    !Array.isArray(post) &&
    isValidId(post.post_id) &&
    isValidId(post.user_id) &&
    typeof post.username === "string" &&
    post.username.trim().length > 0 &&
    typeof post.content === "string" &&
    post.content.trim().length > 0 &&
    post.content.length <= 2000 &&
    typeof post.created_at === "string" &&
    post.created_at.trim().length > 0 &&
    !Number.isNaN(Date.parse(post.created_at)) &&
    isValidCount(post.like_count) &&
    isValidCount(post.comment_count) &&
    typeof post.liked_by_me === "boolean"
  );
}

export function validateFeedResponse(data) {
  if (
    !Array.isArray(data?.posts) ||
    !data.posts.every(isValidFeedPost)
  ) {
    throw new ApiError(
      "Invalid post feed response.",
      200
    );
  }

  return data.posts;
}

export function mergeFeedPosts(existing, incoming) {
  const posts = new Map();

  for (const post of existing) {
    posts.set(post.post_id, post);
  }

  for (const post of incoming) {
    posts.set(post.post_id, post);
  }

  return [...posts.values()];
}

export function getFeedPagination(
  offset,
  receivedCount,
  pageSize = FEED_PAGE_SIZE
) {
  return {
    nextOffset: offset + receivedCount,
    hasMore: receivedCount === pageSize,
  };
}
