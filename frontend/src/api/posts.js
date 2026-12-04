import { apiRequest } from "./client.js";

export function getFeed(
  { limit = 20, offset = 0, signal } = {},
) {
  const params = new URLSearchParams({
    limit: String(limit),
    offset: String(offset),
  });

  return apiRequest(`/posts?${params}`, {
    signal,
  });
}

export function searchPosts(
  query,
  { limit = 20, signal } = {},
) {
  const params = new URLSearchParams({
    q: query,
    limit: String(limit),
  });

  return apiRequest(`/posts/search?${params}`, {
    signal,
  });
}

export function getUserPosts(userId, { signal } = {}) {
  return apiRequest(`/posts/user/${userId}`, {
    signal,
  });
}

export function getPostDetails(postId, { signal } = {}) {
  return apiRequest(`/posts/${postId}`, {
    signal,
  });
}

export function createPost(content) {
  return apiRequest("/posts", {
    method: "POST",
    body: {
      content,
    },
  });
}

export function updatePost(postId, content) {
  return apiRequest(`/posts/${postId}`, {
    method: "PATCH",
    body: {
      content,
    },
  });
}

export function deletePost(postId) {
  return apiRequest(`/posts/${postId}`, {
    method: "DELETE",
  });
}
