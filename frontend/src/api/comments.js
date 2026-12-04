import { apiRequest } from "./client.js";

export function getComments(postId, { signal } = {}) {
  return apiRequest(`/comments/post/${postId}`, {
    signal,
  });
}

export function createComment(postId, content) {
  return apiRequest("/comments", {
    method: "POST",
    body: {
      post_id: postId,
      content,
    },
  });
}

export function updateComment(commentId, content) {
  return apiRequest(`/comments/${commentId}`, {
    method: "PATCH",
    body: {
      content,
    },
  });
}

export function deleteComment(commentId) {
  return apiRequest(`/comments/${commentId}`, {
    method: "DELETE",
  });
}
