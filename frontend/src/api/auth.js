import { apiRequest } from "./client.js";

export function register({ username, email, password, bio = "" }) {
  return apiRequest("/auth/register", {
    method: "POST",
    auth: false,
    body: {
      username,
      email,
      password,
      bio,
    },
  });
}

export function login({ identifier, password }) {
  return apiRequest("/auth/login", {
    method: "POST",
    auth: false,
    body: {
      identifier,
      password,
    },
  });
}

export function getCurrentUser({ signal } = {}) {
  return apiRequest("/auth/me", {
    signal,
  });
}
