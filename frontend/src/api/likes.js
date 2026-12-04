import { apiRequest } from "./client.js";

export function getLikers(postId, { signal } = {}) {
  return apiRequest(`/likes/${postId}`, {
    signal,
  });
}

export function likePost(postId) {
  return apiRequest(`/likes/${postId}`, {
    method: "POST",
  });
}

export function unlikePost(postId) {
  return apiRequest(`/likes/${postId}`, {
    method: "DELETE",
  });
}
