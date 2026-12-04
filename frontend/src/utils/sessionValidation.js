import { ApiError } from "../api/client.js";

export function validateSessionProfile(data) {
  const user = data?.user;

  if (
    !user ||
    typeof user !== "object" ||
    Array.isArray(user) ||
    !Number.isInteger(user.user_id) ||
    user.user_id <= 0 ||
    typeof user.username !== "string" ||
    !user.username.trim()
  ) {
    throw new ApiError(
      "Unable to verify your user profile.",
      200,
    );
  }

  return user;
}

export function isUnauthorizedSession(error) {
  return (
    error instanceof ApiError &&
    error.status === 401
  );
}
