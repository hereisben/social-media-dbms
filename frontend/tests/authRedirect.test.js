import { describe, expect, it } from "vitest";

import { getRedirectPath } from "../src/utils/authRedirect.js";

describe("Authentication redirect", () => {
  it.each([
    "/",
    "/search",
    "/friends",
    "/notifications",
    "/reports",
    "/settings",
    "/profile/1",
    "/profile/123",
    "/posts/1",
    "/posts/456",
  ])("allows protected route %s", pathname => {
    expect(getRedirectPath({ pathname })).toBe(pathname);
  });

  it("preserves query parameters and hash", () => {
    expect(
      getRedirectPath({
        pathname: "/search",
        search: "?q=database",
        hash: "#results",
      }),
    ).toBe("/search?q=database#results");
  });

  it.each([
    "/login",
    "/register",
    "/unknown-page",
    "/profile/0",
    "/profile/-1",
    "/profile/abc",
    "/posts/abc",
    "//example.com",
    "https://example.com",
    "javascript:alert(1)",
    "/\\example.com",
    "/profile/../login",
  ])("rejects invalid destination %s", pathname => {
    expect(getRedirectPath({ pathname })).toBe("/");
  });

  it.each([
    undefined,
    null,
    {},
    { pathname: 123 },
  ])("handles missing or invalid location %#", from => {
    expect(getRedirectPath(from)).toBe("/");
  });

  it("ignores malformed search and hash", () => {
    expect(
      getRedirectPath({
        pathname: "/friends",
        search: "invalid",
        hash: "invalid",
      }),
    ).toBe("/friends");
  });
});
