import { apiRequest } from "./client.js";

export function getFriends({ signal } = {}) {
  return apiRequest("/friendships", {
    signal,
  });
}

export function getIncomingRequests({ signal } = {}) {
  return apiRequest("/friendships/incoming", {
    signal,
  });
}

export function getOutgoingRequests({ signal } = {}) {
  return apiRequest("/friendships/outgoing", {
    signal,
  });
}

export function getFriendSuggestions(
  { limit = 20, signal } = {},
) {
  const params = new URLSearchParams({
    limit: String(limit),
  });

  return apiRequest(`/friendships/suggestions?${params}`, {
    signal,
  });
}

export function getFriendshipStatus(
  userId,
  { signal } = {},
) {
  return apiRequest(`/friendships/status/${userId}`, {
    signal,
  });
}

export function sendFriendRequest(userId) {
  return apiRequest(`/friendships/${userId}`, {
    method: "POST",
  });
}

export function acceptFriendRequest(userId) {
  return apiRequest(`/friendships/${userId}/accept`, {
    method: "PATCH",
  });
}

export function declineFriendRequest(userId) {
  return apiRequest(`/friendships/${userId}/decline`, {
    method: "PATCH",
  });
}

export function removeFriendship(userId) {
  return apiRequest(`/friendships/${userId}`, {
    method: "DELETE",
  });
}
