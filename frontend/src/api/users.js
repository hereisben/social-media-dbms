import { apiRequest } from "./client.js";

export function searchUsers(
  query,
  { limit = 20, signal } = {},
) {
  const params = new URLSearchParams({
    q: query,
    limit: String(limit),
  });

  return apiRequest(`/users/search?${params}`, {
    signal,
  });
}

export function getUserProfile(userId, { signal } = {}) {
  return apiRequest(`/users/${userId}`, {
    signal,
  });
}

export function updateProfile({ email, bio }) {
  return apiRequest("/users/me", {
    method: "PATCH",
    body: {
      ...(email !== undefined ? { email } : {}),
      ...(bio !== undefined ? { bio } : {}),
    },
  });
}

export function changePassword({
  currentPassword,
  newPassword,
}) {
  return apiRequest("/users/me/password", {
    method: "PATCH",
    body: {
      currentPassword,
      newPassword,
    },
  });
}

export function deleteAccount(password) {
  return apiRequest("/users/me", {
    method: "DELETE",
    body: {
      password,
    },
  });
}
