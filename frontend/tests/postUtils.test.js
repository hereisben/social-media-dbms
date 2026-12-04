import {
  describe,
  expect,
  it,
} from "vitest";

import {
  MAX_POST_LENGTH,
  validatePostContent,
  isPostOwner,
  formatPostDate,
  formatPostCount,
} from "../src/utils/postUtils.js";

describe("Post content validation", () => {
  it("matches the backend content limit", () => {
    expect(MAX_POST_LENGTH).toBe(2000);
  });

  it.each([
    "Hello world",
    "  Hello world  ",
    "First line\nSecond line",
    "a".repeat(2000),
    "  " + "a".repeat(2000) + "  ",
  ])("accepts valid content %#", content => {
    expect(validatePostContent(content)).toBeNull();
  });

  it.each([
    "",
    " ",
    "\n\t",
    null,
    undefined,
    123,
    {},
    [],
  ])("rejects missing or invalid content %#", content => {
    expect(validatePostContent(content)).toBe(
      "Please enter some content."
    );
  });

  it.each([
    "a".repeat(2001),
    "a".repeat(3000),
  ])("rejects excessive content %#", content => {
    expect(validatePostContent(content)).toBe(
      "Post content must not exceed 2000 characters."
    );
  });

  it("uses UTF-16 length like the backend", () => {
    expect(
      validatePostContent("\u{1F642}".repeat(1000))
    ).toBeNull();

    expect(
      validatePostContent("\u{1F642}".repeat(1001))
    ).toBe(
      "Post content must not exceed 2000 characters."
    );
  });
});

describe("Post ownership", () => {
  it("recognizes the current user's own post", () => {
    expect(
      isPostOwner(
        { user_id: 10 },
        { user_id: 10 }
      )
    ).toBe(true);
  });

  it("rejects another user's post", () => {
    expect(
      isPostOwner(
        { user_id: 10 },
        { user_id: 11 }
      )
    ).toBe(false);
  });

  it.each([
    [null, { user_id: 10 }],
    [{ user_id: 10 }, null],
    [{}, {}],
    [{ user_id: 0 }, { user_id: 0 }],
    [{ user_id: -1 }, { user_id: -1 }],
    [{ user_id: "10" }, { user_id: 10 }],
    [{ user_id: 10 }, { user_id: "10" }],
    [{ user_id: 1.5 }, { user_id: 1.5 }],
  ])("rejects invalid ownership data %#", (post, user) => {
    expect(isPostOwner(post, user)).toBe(false);
  });
});

describe("Post date formatting", () => {
  it("formats a valid timestamp", () => {
    const value = "2026-12-04T18:30:00.000Z";

    const expected = new Intl.DateTimeFormat("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    }).format(new Date(value));

    expect(formatPostDate(value)).toBe(expected);
  });

  it.each([
    null,
    undefined,
    "",
    " ",
    "invalid-date",
    123,
  ])("handles invalid timestamps %#", value => {
    expect(formatPostDate(value)).toBe("Unknown date");
  });
});

describe("Post engagement counts", () => {
  it.each([
    [0, "like", "0 likes"],
    [1, "like", "1 like"],
    [10, "like", "10 likes"],
    [0, "comment", "0 comments"],
    [1, "comment", "1 comment"],
    [12, "comment", "12 comments"],
    [-1, "like", "0 likes"],
    [null, "like", "0 likes"],
    [undefined, "comment", "0 comments"],
    ["5", "like", "0 likes"],
    [1.5, "comment", "0 comments"],
    [NaN, "like", "0 likes"],
  ])("formats engagement count %#", (value, label, expected) => {
    expect(
      formatPostCount(value, label)
    ).toBe(expected);
  });
});
