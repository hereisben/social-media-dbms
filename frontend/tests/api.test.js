import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import * as auth from "../src/api/auth.js";
import * as users from "../src/api/users.js";
import * as posts from "../src/api/posts.js";
import * as comments from "../src/api/comments.js";
import * as likes from "../src/api/likes.js";
import * as friendships from "../src/api/friendships.js";
import * as notifications from "../src/api/notifications.js";
import * as reports from "../src/api/reports.js";

import { setToken } from "../src/api/client.js";

const BASE_URL = (
  import.meta.env.VITE_API_BASE_URL ||
  "http://localhost:5000/api"
).replace(/\/+$/, "");

const TOKEN = "mock-jwt-token";

const RESPONSE = {
  message: "Success",
};

let fetchMock;

beforeEach(() => {
  const storage = new Map();

  vi.stubGlobal("sessionStorage", {
    getItem: vi.fn((key) => storage.get(key) ?? null),
    setItem: vi.fn((key, value) => {
      storage.set(key, String(value));
    }),
    removeItem: vi.fn((key) => {
      storage.delete(key);
    }),
  });

  fetchMock = vi.fn().mockResolvedValue({
    ok: true,
    status: 200,
    text: vi.fn().mockResolvedValue(
      JSON.stringify(RESPONSE),
    ),
  });

  vi.stubGlobal("fetch", fetchMock);

  setToken(TOKEN);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

async function verifyRequest(
  action,
  {
    path,
    method = "GET",
    body,
    authenticated = true,
    signal,
  },
) {
  const result = await action();

  expect(result).toEqual(RESPONSE);

  expect(fetchMock).toHaveBeenCalledTimes(1);

  const [url, options] = fetchMock.mock.calls[0];

  expect(url).toBe(`${BASE_URL}${path}`);
  expect(options.method).toBe(method);

  expect(options.headers.Accept).toBe(
    "application/json",
  );

  if (authenticated) {
    expect(options.headers.Authorization).toBe(
      `Bearer ${TOKEN}`,
    );
  } else {
    expect(options.headers).not.toHaveProperty(
      "Authorization",
    );
  }

  if (body !== undefined) {
    expect(options.body).toBe(JSON.stringify(body));

    expect(options.headers["Content-Type"]).toBe(
      "application/json",
    );
  } else {
    expect(options).not.toHaveProperty("body");

    expect(options.headers).not.toHaveProperty(
      "Content-Type",
    );
  }

  expect(options.signal).toBe(signal);
}

describe("Authentication API", () => {
  it("registers a new user", async () => {
    const body = {
      username: "test_user",
      email: "test@example.com",
      password: "TestPassword123",
      bio: "Test bio",
    };

    await verifyRequest(
      () => auth.register(body),
      {
        path: "/auth/register",
        method: "POST",
        body,
        authenticated: false,
      },
    );
  });

  it("logs in with identifier and password", async () => {
    const body = {
      identifier: "test_user",
      password: "TestPassword123",
    };

    await verifyRequest(
      () => auth.login(body),
      {
        path: "/auth/login",
        method: "POST",
        body,
        authenticated: false,
      },
    );
  });

  it("retrieves the authenticated user", async () => {
    const { signal } = new AbortController();

    await verifyRequest(
      () => auth.getCurrentUser({ signal }),
      {
        path: "/auth/me",
        signal,
      },
    );
  });
});

describe("Users API", () => {
  it("searches users with encoded query parameters", async () => {
    const { signal } = new AbortController();

    await verifyRequest(
      () => users.searchUsers("CS & SQL", {
        limit: 10,
        signal,
      }),
      {
        path: "/users/search?q=CS+%26+SQL&limit=10",
        signal,
      },
    );
  });

  it("retrieves a user profile", async () => {
    const { signal } = new AbortController();

    await verifyRequest(
      () => users.getUserProfile(5, { signal }),
      {
        path: "/users/5",
        signal,
      },
    );
  });

  it("updates the current user profile", async () => {
    const body = {
      email: "updated@example.com",
      bio: "Updated bio",
    };

    await verifyRequest(
      () => users.updateProfile(body),
      {
        path: "/users/me",
        method: "PATCH",
        body,
      },
    );
  });

  it("changes the current user password", async () => {
    const body = {
      currentPassword: "OldPassword123",
      newPassword: "NewPassword123",
    };

    await verifyRequest(
      () => users.changePassword(body),
      {
        path: "/users/me/password",
        method: "PATCH",
        body,
      },
    );
  });

  it("deletes the current user account", async () => {
    await verifyRequest(
      () => users.deleteAccount("TestPassword123"),
      {
        path: "/users/me",
        method: "DELETE",
        body: {
          password: "TestPassword123",
        },
      },
    );
  });
});

describe("Posts API", () => {
  it("retrieves the home feed with pagination", async () => {
    const { signal } = new AbortController();

    await verifyRequest(
      () => posts.getFeed({
        limit: 10,
        offset: 20,
        signal,
      }),
      {
        path: "/posts?limit=10&offset=20",
        signal,
      },
    );
  });

  it("searches posts with encoded query parameters", async () => {
    const { signal } = new AbortController();

    await verifyRequest(
      () => posts.searchPosts("SQL + React", {
        limit: 15,
        signal,
      }),
      {
        path: "/posts/search?q=SQL+%2B+React&limit=15",
        signal,
      },
    );
  });

  it("retrieves posts belonging to a user", async () => {
    const { signal } = new AbortController();

    await verifyRequest(
      () => posts.getUserPosts(5, { signal }),
      {
        path: "/posts/user/5",
        signal,
      },
    );
  });

  it("retrieves post details", async () => {
    const { signal } = new AbortController();

    await verifyRequest(
      () => posts.getPostDetails(22, { signal }),
      {
        path: "/posts/22",
        signal,
      },
    );
  });

  it("creates a post", async () => {
    await verifyRequest(
      () => posts.createPost("New post"),
      {
        path: "/posts",
        method: "POST",
        body: {
          content: "New post",
        },
      },
    );
  });

  it("updates a post", async () => {
    await verifyRequest(
      () => posts.updatePost(22, "Updated post"),
      {
        path: "/posts/22",
        method: "PATCH",
        body: {
          content: "Updated post",
        },
      },
    );
  });

  it("deletes a post", async () => {
    await verifyRequest(
      () => posts.deletePost(22),
      {
        path: "/posts/22",
        method: "DELETE",
      },
    );
  });
});

describe("Comments API", () => {
  it("retrieves comments for a post", async () => {
    const { signal } = new AbortController();

    await verifyRequest(
      () => comments.getComments(22, { signal }),
      {
        path: "/comments/post/22",
        signal,
      },
    );
  });

  it("creates a comment", async () => {
    await verifyRequest(
      () => comments.createComment(22, "New comment"),
      {
        path: "/comments",
        method: "POST",
        body: {
          post_id: 22,
          content: "New comment",
        },
      },
    );
  });

  it("updates a comment", async () => {
    await verifyRequest(
      () => comments.updateComment(9, "Updated comment"),
      {
        path: "/comments/9",
        method: "PATCH",
        body: {
          content: "Updated comment",
        },
      },
    );
  });

  it("deletes a comment", async () => {
    await verifyRequest(
      () => comments.deleteComment(9),
      {
        path: "/comments/9",
        method: "DELETE",
      },
    );
  });
});

describe("Likes API", () => {
  it("retrieves users who liked a post", async () => {
    const { signal } = new AbortController();

    await verifyRequest(
      () => likes.getLikers(22, { signal }),
      {
        path: "/likes/22",
        signal,
      },
    );
  });

  it("likes a post", async () => {
    await verifyRequest(
      () => likes.likePost(22),
      {
        path: "/likes/22",
        method: "POST",
      },
    );
  });

  it("unlikes a post", async () => {
    await verifyRequest(
      () => likes.unlikePost(22),
      {
        path: "/likes/22",
        method: "DELETE",
      },
    );
  });
});

describe("Friendships API", () => {
  it("retrieves accepted friends", async () => {
    const { signal } = new AbortController();

    await verifyRequest(
      () => friendships.getFriends({ signal }),
      {
        path: "/friendships",
        signal,
      },
    );
  });

  it("retrieves incoming friend requests", async () => {
    const { signal } = new AbortController();

    await verifyRequest(
      () => friendships.getIncomingRequests({ signal }),
      {
        path: "/friendships/incoming",
        signal,
      },
    );
  });

  it("retrieves outgoing friend requests", async () => {
    const { signal } = new AbortController();

    await verifyRequest(
      () => friendships.getOutgoingRequests({ signal }),
      {
        path: "/friendships/outgoing",
        signal,
      },
    );
  });

  it("retrieves friend suggestions", async () => {
    const { signal } = new AbortController();

    await verifyRequest(
      () => friendships.getFriendSuggestions({
        limit: 10,
        signal,
      }),
      {
        path: "/friendships/suggestions?limit=10",
        signal,
      },
    );
  });

  it("retrieves friendship status", async () => {
    const { signal } = new AbortController();

    await verifyRequest(
      () => friendships.getFriendshipStatus(5, {
        signal,
      }),
      {
        path: "/friendships/status/5",
        signal,
      },
    );
  });

  it("sends a friend request", async () => {
    await verifyRequest(
      () => friendships.sendFriendRequest(5),
      {
        path: "/friendships/5",
        method: "POST",
      },
    );
  });

  it("accepts a friend request", async () => {
    await verifyRequest(
      () => friendships.acceptFriendRequest(5),
      {
        path: "/friendships/5/accept",
        method: "PATCH",
      },
    );
  });

  it("declines a friend request", async () => {
    await verifyRequest(
      () => friendships.declineFriendRequest(5),
      {
        path: "/friendships/5/decline",
        method: "PATCH",
      },
    );
  });

  it("removes a friendship", async () => {
    await verifyRequest(
      () => friendships.removeFriendship(5),
      {
        path: "/friendships/5",
        method: "DELETE",
      },
    );
  });
});

describe("Notifications API", () => {
  it("retrieves notifications", async () => {
    const { signal } = new AbortController();

    await verifyRequest(
      () => notifications.getNotifications({
        limit: 15,
        signal,
      }),
      {
        path: "/notifications?limit=15",
        signal,
      },
    );
  });

  it("retrieves the unread notification count", async () => {
    const { signal } = new AbortController();

    await verifyRequest(
      () => notifications.getUnreadCount({ signal }),
      {
        path: "/notifications/unread-count",
        signal,
      },
    );
  });

  it("marks all notifications as read", async () => {
    await verifyRequest(
      () => notifications.markAllNotificationsRead(),
      {
        path: "/notifications/read-all",
        method: "PATCH",
      },
    );
  });

  it("marks one notification as read", async () => {
    await verifyRequest(
      () => notifications.markNotificationRead(10),
      {
        path: "/notifications/10/read",
        method: "PATCH",
      },
    );
  });

  it("clears read notifications", async () => {
    await verifyRequest(
      () => notifications.clearReadNotifications(),
      {
        path: "/notifications/read",
        method: "DELETE",
      },
    );
  });

  it("deletes a notification", async () => {
    await verifyRequest(
      () => notifications.deleteNotification(10),
      {
        path: "/notifications/10",
        method: "DELETE",
      },
    );
  });
});

describe("Reports API", () => {
  it("retrieves top posts", async () => {
    const { signal } = new AbortController();

    await verifyRequest(
      () => reports.getTopPosts({
        limit: 10,
        signal,
      }),
      {
        path: "/reports/top-posts?limit=10",
        signal,
      },
    );
  });

  it("retrieves active users", async () => {
    const { signal } = new AbortController();

    await verifyRequest(
      () => reports.getActiveUsers({
        limit: 10,
        signal,
      }),
      {
        path: "/reports/active-users?limit=10",
        signal,
      },
    );
  });

  it("retrieves users without posts", async () => {
    const { signal } = new AbortController();

    await verifyRequest(
      () => reports.getUsersWithoutPosts({ signal }),
      {
        path: "/reports/users-without-posts",
        signal,
      },
    );
  });
});

describe("Default parameters and edge cases", () => {
  it("registers with an empty bio by default", async () => {
    const input = {
      username: "test_user",
      email: "test@example.com",
      password: "TestPassword123",
    };

    await verifyRequest(
      () => auth.register(input),
      {
        path: "/auth/register",
        method: "POST",
        authenticated: false,
        body: {
          ...input,
          bio: "",
        },
      },
    );
  });

  it("uses the default user search limit", async () => {
    await verifyRequest(
      () => users.searchUsers("alex"),
      {
        path: "/users/search?q=alex&limit=20",
      },
    );
  });

  it("updates only the supplied bio field", async () => {
    await verifyRequest(
      () => users.updateProfile({ bio: "New bio" }),
      {
        path: "/users/me",
        method: "PATCH",
        body: {
          bio: "New bio",
        },
      },
    );
  });

  it("updates only the supplied email field", async () => {
    await verifyRequest(
      () => users.updateProfile({
        email: "new@example.com",
      }),
      {
        path: "/users/me",
        method: "PATCH",
        body: {
          email: "new@example.com",
        },
      },
    );
  });

  it("preserves an intentionally empty bio", async () => {
    await verifyRequest(
      () => users.updateProfile({ bio: "" }),
      {
        path: "/users/me",
        method: "PATCH",
        body: {
          bio: "",
        },
      },
    );
  });

  it("uses default home feed pagination", async () => {
    await verifyRequest(
      () => posts.getFeed(),
      {
        path: "/posts?limit=20&offset=0",
      },
    );
  });

  it("uses the default post search limit", async () => {
    await verifyRequest(
      () => posts.searchPosts("database"),
      {
        path: "/posts/search?q=database&limit=20",
      },
    );
  });

  it("uses the default friend suggestions limit", async () => {
    await verifyRequest(
      () => friendships.getFriendSuggestions(),
      {
        path: "/friendships/suggestions?limit=20",
      },
    );
  });

  it("uses the default notifications limit", async () => {
    await verifyRequest(
      () => notifications.getNotifications(),
      {
        path: "/notifications?limit=20",
      },
    );
  });

  it("uses the default top posts limit", async () => {
    await verifyRequest(
      () => reports.getTopPosts(),
      {
        path: "/reports/top-posts?limit=20",
      },
    );
  });

  it("uses the default active users limit", async () => {
    await verifyRequest(
      () => reports.getActiveUsers(),
      {
        path: "/reports/active-users?limit=20",
      },
    );
  });
});
