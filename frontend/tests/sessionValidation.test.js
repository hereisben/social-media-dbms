import {
  describe,
  expect,
  it,
} from "vitest";

import { ApiError } from "../src/api/client.js";

import {
  validateSessionProfile,
  isUnauthorizedSession,
} from "../src/utils/sessionValidation.js";

describe("validateSessionProfile", () => {
  it("accepts a valid authenticated profile", () => {
    const user = {
      user_id: 316,
      username: "test_user",
    };

    expect(
      validateSessionProfile({ user }),
    ).toBe(user);
  });

  it("preserves additional profile fields", () => {
    const user = {
      user_id: 1,
      username: "alex_chen",
      bio: "Example bio",
      post_count: 3,
      friend_count: 2,
      likes_received: 5,
    };

    expect(
      validateSessionProfile({ user }),
    ).toEqual(user);
  });

  it.each([
    ["undefined response", undefined],
    ["null response", null],
    ["missing user", {}],
    ["null user", { user: null }],
    ["string user", { user: "test" }],
    ["array user", { user: [] }],
    ["empty user", { user: {} }],
    [
      "missing user ID",
      { user: { username: "test" } },
    ],
    [
      "string user ID",
      { user: { user_id: "1", username: "test" } },
    ],
    [
      "zero user ID",
      { user: { user_id: 0, username: "test" } },
    ],
    [
      "negative user ID",
      { user: { user_id: -1, username: "test" } },
    ],
    [
      "fractional user ID",
      { user: { user_id: 1.5, username: "test" } },
    ],
    [
      "missing username",
      { user: { user_id: 1 } },
    ],
    [
      "null username",
      { user: { user_id: 1, username: null } },
    ],
    [
      "numeric username",
      { user: { user_id: 1, username: 123 } },
    ],
    [
      "empty username",
      { user: { user_id: 1, username: "" } },
    ],
    [
      "whitespace username",
      { user: { user_id: 1, username: "   " } },
    ],
  ])("rejects %s", (_label, data) => {
    expect(
      () => validateSessionProfile(data),
    ).toThrow("Unable to verify your user profile.");
  });

  it("uses ApiError for malformed profiles", () => {
    expect(
      () => validateSessionProfile({ user: null }),
    ).toThrow(ApiError);
  });
});

describe("isUnauthorizedSession", () => {
  it.each([
    "Authentication required",
    "Invalid or expired token",
    "Invalid token",
    "Account no longer exists",
  ])("recognizes HTTP 401: %s", message => {
    expect(
      isUnauthorizedSession(
        new ApiError(message, 401),
      ),
    ).toBe(true);
  });

  it.each([
    0,
    200,
    400,
    403,
    404,
    429,
    500,
    502,
    503,
    504,
  ])("does not classify HTTP %s as unauthorized", status => {
    expect(
      isUnauthorizedSession(
        new ApiError("Example failure", status),
      ),
    ).toBe(false);
  });

  it("does not classify ordinary errors as unauthorized", () => {
    expect(
      isUnauthorizedSession(new Error("Network error")),
    ).toBe(false);
  });

  it("does not classify missing errors as unauthorized", () => {
    expect(
      isUnauthorizedSession(null),
    ).toBe(false);
  });
});
