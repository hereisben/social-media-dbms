import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import {
  ApiError,
  apiRequest,
  getToken,
  setToken,
  clearToken,
} from "../src/api/client.js";

const BASE_URL = (
  import.meta.env.VITE_API_BASE_URL ||
  "http://localhost:5000/api"
).replace(/\/+$/, "");

const TEST_TOKEN = "mock-jwt-token";

function mockResponse(status = 200, data = {}) {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: vi.fn().mockResolvedValue(
      data === null ? "" : JSON.stringify(data),
    ),
  };
}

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

  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("Token management", () => {
  it("returns null when no token exists", () => {
    expect(getToken()).toBeNull();
  });

  it("stores a JWT token", () => {
    setToken(TEST_TOKEN);
    expect(getToken()).toBe(TEST_TOKEN);
  });

  it("replaces an existing token", () => {
    setToken("old-token");
    setToken("new-token");

    expect(getToken()).toBe("new-token");
  });

  it("clears the stored token", () => {
    setToken(TEST_TOKEN);
    clearToken();

    expect(getToken()).toBeNull();
  });

  it("uses the expected session storage key", () => {
    setToken(TEST_TOKEN);

    expect(sessionStorage.setItem).toHaveBeenCalledWith(
      "social_media_token",
      TEST_TOKEN,
    );
  });
});

describe("Request construction", () => {
  it("uses GET by default", async () => {
    fetchMock.mockResolvedValue(mockResponse());

    await apiRequest("/posts");

    expect(fetchMock).toHaveBeenCalledWith(
      `${BASE_URL}/posts`,
      expect.objectContaining({
        method: "GET",
      }),
    );
  });

  it("normalizes paths without a leading slash", async () => {
    fetchMock.mockResolvedValue(mockResponse());

    await apiRequest("posts");

    expect(fetchMock).toHaveBeenCalledWith(
      `${BASE_URL}/posts`,
      expect.any(Object),
    );
  });

  it("includes the JSON Accept header", async () => {
    fetchMock.mockResolvedValue(mockResponse());

    await apiRequest("/posts");

    const [, options] = fetchMock.mock.calls[0];

    expect(options.headers.Accept).toBe(
      "application/json",
    );
  });

  it("includes the stored Bearer token", async () => {
    setToken(TEST_TOKEN);
    fetchMock.mockResolvedValue(mockResponse());

    await apiRequest("/posts");

    const [, options] = fetchMock.mock.calls[0];

    expect(options.headers.Authorization).toBe(
      `Bearer ${TEST_TOKEN}`,
    );
  });

  it("omits Authorization when no token exists", async () => {
    fetchMock.mockResolvedValue(mockResponse());

    await apiRequest("/posts");

    const [, options] = fetchMock.mock.calls[0];

    expect(options.headers).not.toHaveProperty(
      "Authorization",
    );
  });

  it("omits Authorization for public requests", async () => {
    setToken(TEST_TOKEN);
    fetchMock.mockResolvedValue(mockResponse());

    await apiRequest("/auth/login", {
      method: "POST",
      auth: false,
    });

    const [, options] = fetchMock.mock.calls[0];

    expect(options.headers).not.toHaveProperty(
      "Authorization",
    );
  });

  it.each(["POST", "PATCH", "DELETE"])(
    "supports the %s HTTP method",
    async (method) => {
      fetchMock.mockResolvedValue(mockResponse());

      await apiRequest("/example", { method });

      expect(fetchMock).toHaveBeenCalledWith(
        `${BASE_URL}/example`,
        expect.objectContaining({ method }),
      );
    },
  );

  it("serializes request bodies as JSON", async () => {
    const body = { content: "Test post" };

    fetchMock.mockResolvedValue(mockResponse());

    await apiRequest("/posts", {
      method: "POST",
      body,
    });

    const [, options] = fetchMock.mock.calls[0];

    expect(options.body).toBe(JSON.stringify(body));

    expect(options.headers["Content-Type"]).toBe(
      "application/json",
    );
  });

  it("does not send a body when none is provided", async () => {
    fetchMock.mockResolvedValue(mockResponse());

    await apiRequest("/posts");

    const [, options] = fetchMock.mock.calls[0];

    expect(options).not.toHaveProperty("body");

    expect(options.headers).not.toHaveProperty(
      "Content-Type",
    );
  });

  it("supports a JSON body in DELETE requests", async () => {
    const body = { password: "example-password" };

    fetchMock.mockResolvedValue(mockResponse());

    await apiRequest("/users/me", {
      method: "DELETE",
      body,
    });

    const [, options] = fetchMock.mock.calls[0];

    expect(options.method).toBe("DELETE");
    expect(options.body).toBe(JSON.stringify(body));
  });

  it("passes AbortSignal to fetch", async () => {
    const controller = new AbortController();

    fetchMock.mockResolvedValue(mockResponse());

    await apiRequest("/posts", {
      signal: controller.signal,
    });

    expect(fetchMock).toHaveBeenCalledWith(
      `${BASE_URL}/posts`,
      expect.objectContaining({
        signal: controller.signal,
      }),
    );
  });
});

describe("Successful responses", () => {
  it("returns parsed JSON data", async () => {
    const data = {
      posts: [{ post_id: 1, content: "Hello" }],
    };

    fetchMock.mockResolvedValue(mockResponse(200, data));

    await expect(apiRequest("/posts")).resolves.toEqual(
      data,
    );
  });

  it("supports HTTP 201 responses", async () => {
    const data = { message: "Created" };

    fetchMock.mockResolvedValue(mockResponse(201, data));

    await expect(
      apiRequest("/posts", { method: "POST" }),
    ).resolves.toEqual(data);
  });

  it("returns null for an empty response", async () => {
    fetchMock.mockResolvedValue(mockResponse(204, null));

    await expect(
      apiRequest("/example"),
    ).resolves.toBeNull();
  });
});

describe("HTTP error handling", () => {
  it.each([400, 401, 403, 404, 409, 500])(
    "preserves HTTP %s and backend error data",
    async (status) => {
      const data = { message: "Request error" };

      fetchMock.mockResolvedValue(
        mockResponse(status, data),
      );

      await expect(
        apiRequest("/example"),
      ).rejects.toMatchObject({
        name: "ApiError",
        message: "Request error",
        status,
        data,
      });
    },
  );

  it("throws an ApiError instance", async () => {
    fetchMock.mockResolvedValue(
      mockResponse(404, { message: "Not found" }),
    );

    await expect(
      apiRequest("/example"),
    ).rejects.toBeInstanceOf(ApiError);
  });

  it("uses a fallback message when none is provided", async () => {
    fetchMock.mockResolvedValue(mockResponse(500, {}));

    await expect(
      apiRequest("/example"),
    ).rejects.toMatchObject({
      message: "Request failed (500).",
      status: 500,
    });
  });

  it("does not automatically clear a token on HTTP 401", async () => {
    setToken(TEST_TOKEN);

    fetchMock.mockResolvedValue(
      mockResponse(401, {
        message: "Incorrect current password",
      }),
    );

    await expect(
      apiRequest("/users/me/password"),
    ).rejects.toBeInstanceOf(ApiError);

    expect(getToken()).toBe(TEST_TOKEN);
  });
});

describe("Network and response errors", () => {
  it("handles network connection failures", async () => {
    fetchMock.mockRejectedValue(
      new TypeError("Failed to fetch"),
    );

    await expect(
      apiRequest("/posts"),
    ).rejects.toMatchObject({
      name: "ApiError",
      status: 0,
      message:
        "Unable to connect to the server. Please try again.",
    });
  });

  it("preserves AbortError for cancelled requests", async () => {
    const error = new Error("Request aborted");
    error.name = "AbortError";

    fetchMock.mockRejectedValue(error);

    await expect(
      apiRequest("/posts"),
    ).rejects.toBe(error);
  });

  it("rejects invalid JSON in successful responses", async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      text: vi.fn().mockResolvedValue("<html>Error</html>"),
    });

    await expect(
      apiRequest("/posts"),
    ).rejects.toMatchObject({
      name: "ApiError",
      status: 200,
      message: "Invalid response from the server.",
    });
  });

  it("handles non-JSON HTTP error responses", async () => {
    fetchMock.mockResolvedValue({
      ok: false,
      status: 502,
      text: vi.fn().mockResolvedValue("Bad Gateway"),
    });

    await expect(
      apiRequest("/posts"),
    ).rejects.toMatchObject({
      name: "ApiError",
      status: 502,
      message: "Request failed (502).",
    });
  });
});
