import { apiRequest } from "./client.js";

export function getTopPosts(
  { limit = 20, signal } = {},
) {
  const params = new URLSearchParams({
    limit: String(limit),
  });

  return apiRequest(`/reports/top-posts?${params}`, {
    signal,
  });
}

export function getActiveUsers(
  { limit = 20, signal } = {},
) {
  const params = new URLSearchParams({
    limit: String(limit),
  });

  return apiRequest(`/reports/active-users?${params}`, {
    signal,
  });
}

export function getUsersWithoutPosts({ signal } = {}) {
  return apiRequest("/reports/users-without-posts", {
    signal,
  });
}
