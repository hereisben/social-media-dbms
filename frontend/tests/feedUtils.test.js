import {
  describe,
  expect,
  it,
} from "vitest";

import { ApiError } from "../src/api/client.js";

import {
  FEED_PAGE_SIZE,
  isValidFeedPost,
  validateFeedResponse,
  mergeFeedPosts,
  getFeedPagination,
} from "../src/utils/feedUtils.js";

const validPost = {
  post_id: 22,
  user_id: 1,
  username: "alex_chen",
  content: "Database project update",
  created_at: "2026-12-04T18:30:00.000Z",
  like_count: 8,
  comment_count: 3,
  liked_by_me: true,
};

function makePost(id, overrides = {}) {
  return {
    ...validPost,
    post_id: id,
    ...overrides,
  };
}

describe("Feed post validation", () => {
  it("accepts a complete valid post", () => {
    expect(isValidFeedPost(validPost)).toBe(true);
  });

  it("accepts zero engagement and unliked state", () => {
    expect(
      isValidFeedPost({
        ...validPost,
        like_count: 0,
        comment_count: 0,
        liked_by_me: false,
      })
    ).toBe(true);
  });

  it("accepts maximum-length content", () => {
    expect(
      isValidFeedPost({
        ...validPost,
        content: "a".repeat(2000),
      })
    ).toBe(true);
  });

  it.each([
    null,
    undefined,
    [],
    {},
    "invalid",
  ])("rejects malformed post %#", post => {
    expect(isValidFeedPost(post)).toBe(false);
  });

  it.each([
    ["post_id", 0],
    ["post_id", -1],
    ["post_id", "22"],
    ["post_id", 1.5],
    ["post_id", 2147483648],
    ["user_id", null],
    ["user_id", 0],
    ["user_id", "1"],
    ["username", ""],
    ["username", "   "],
    ["username", null],
    ["content", ""],
    ["content", "   "],
    ["content", 123],
    ["content", "a".repeat(2001)],
    ["created_at", null],
    ["created_at", ""],
    ["created_at", "invalid-date"],
    ["like_count", -1],
    ["like_count", "8"],
    ["like_count", 1.5],
    ["comment_count", null],
    ["comment_count", -1],
    ["liked_by_me", "true"],
    ["liked_by_me", undefined],
  ])("rejects invalid %s %#", (field, value) => {
    expect(
      isValidFeedPost({
        ...validPost,
        [field]: value,
      })
    ).toBe(false);
  });
});

describe("Feed response validation", () => {
  it("returns the original valid posts array", () => {
    const posts = [
      validPost,
      makePost(21),
    ];

    expect(
      validateFeedResponse({ posts })
    ).toBe(posts);
  });

  it("accepts an empty feed", () => {
    expect(
      validateFeedResponse({ posts: [] })
    ).toEqual([]);
  });

  it.each([
    null,
    undefined,
    {},
    [],
    { posts: null },
    { posts: {} },
    { posts: "invalid" },
    { posts: [null] },
    { posts: [validPost, {}] },
  ])("rejects malformed response %#", data => {
    expect(
      () => validateFeedResponse(data)
    ).toThrow("Invalid post feed response.");
  });

  it("returns an ApiError for malformed responses", () => {
    expect(
      () => validateFeedResponse({})
    ).toThrow(ApiError);
  });
});

describe("Feed post merging", () => {
  it("returns an empty array for empty inputs", () => {
    expect(
      mergeFeedPosts([], [])
    ).toEqual([]);
  });

  it("accepts the initial page", () => {
    const incoming = [
      makePost(22),
      makePost(21),
    ];

    expect(
      mergeFeedPosts([], incoming)
    ).toEqual(incoming);
  });

  it("appends new posts in response order", () => {
    const result = mergeFeedPosts(
      [makePost(22), makePost(21)],
      [makePost(20), makePost(19)]
    );

    expect(
      result.map(post => post.post_id)
    ).toEqual([22, 21, 20, 19]);
  });

  it("removes duplicate post IDs across pages", () => {
    const result = mergeFeedPosts(
      [makePost(22), makePost(21)],
      [makePost(21), makePost(20)]
    );

    expect(
      result.map(post => post.post_id)
    ).toEqual([22, 21, 20]);
  });

  it("uses the latest data for duplicate posts", () => {
    const updated = makePost(22, {
      content: "Updated content",
      like_count: 12,
    });

    const result = mergeFeedPosts(
      [makePost(22), makePost(21)],
      [updated]
    );

    expect(result[0]).toBe(updated);

    expect(
      result.map(post => post.post_id)
    ).toEqual([22, 21]);
  });

  it("deduplicates repeated IDs in one page", () => {
    const result = mergeFeedPosts(
      [],
      [makePost(22), makePost(22), makePost(21)]
    );

    expect(
      result.map(post => post.post_id)
    ).toEqual([22, 21]);
  });

  it("preserves existing posts for an empty page", () => {
    const existing = [makePost(22)];

    expect(
      mergeFeedPosts(existing, [])
    ).toEqual(existing);
  });

  it("does not mutate input arrays or post objects", () => {
    const original = Object.freeze(makePost(22));
    const incomingPost = Object.freeze(
      makePost(22, { like_count: 99 })
    );

    const existing = Object.freeze([original]);
    const incoming = Object.freeze([incomingPost]);

    const result = mergeFeedPosts(existing, incoming);

    expect(original.like_count).toBe(8);
    expect(result[0].like_count).toBe(99);
    expect(result).not.toBe(existing);
    expect(result).not.toBe(incoming);
  });
});

describe("Feed pagination", () => {
  it("uses the backend default page size", () => {
    expect(FEED_PAGE_SIZE).toBe(20);
  });

  it.each([
    [0, 20, 20, true],
    [20, 20, 40, true],
    [40, 5, 45, false],
    [0, 0, 0, false],
    [20, 0, 20, false],
    [0, 19, 19, false],
  ])(
    "handles offset %i with %i records",
    (offset, count, nextOffset, hasMore) => {
      expect(
        getFeedPagination(offset, count)
      ).toEqual({
        nextOffset,
        hasMore,
      });
    }
  );

  it("supports a custom page size", () => {
    expect(
      getFeedPagination(10, 10, 10)
    ).toEqual({
      nextOffset: 20,
      hasMore: true,
    });
  });

  it("uses raw received count rather than unique count", () => {
    const existing = [makePost(22)];

    const incoming = [
      makePost(22),
      makePost(21),
    ];

    const merged = mergeFeedPosts(existing, incoming);

    expect(merged.length).toBe(2);

    expect(
      getFeedPagination(1, incoming.length, 2)
    ).toEqual({
      nextOffset: 3,
      hasMore: true,
    });
  });
});
