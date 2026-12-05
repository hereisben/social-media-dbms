import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

import { getFeed } from "../api/posts.js";

import {
  ApiError,
  getToken,
} from "../api/client.js";

import { useAuth } from "./useAuth.js";

import {
  FEED_PAGE_SIZE,
  validateFeedResponse,
  mergeFeedPosts,
  getFeedPagination,
} from "../utils/feedUtils.js";

const FEED_TIMEOUT_MS = 10000;

export function useFeed() {
  const { logout } = useAuth();

  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);

  const [error, setError] = useState(null);
  const [loadMoreError, setLoadMoreError] = useState(null);

  const [hasMore, setHasMore] = useState(false);

  const activeRequest = useRef(null);

  const pagination = useRef({
    nextOffset: 0,
    hasMore: false,
  });

  // Cancel the current request and invalidate its result.
  const cancelRequest = useCallback(() => {
    const request = activeRequest.current;

    activeRequest.current = null;

    request?.abort();
  }, []);

  // Fetch either the first page or the next page.
  const fetchPage = useCallback(
    async ({ append = false } = {}) => {
      if (
        append &&
        (
          activeRequest.current ||
          !pagination.current.hasMore
        )
      ) {
        return false;
      }

      if (!append) {
        cancelRequest();

        pagination.current = {
          nextOffset: 0,
          hasMore: false,
        };

        setPosts([]);
        setHasMore(false);
        setLoading(true);
        setLoadingMore(false);
        setError(null);
        setLoadMoreError(null);
      } else {
        setLoadingMore(true);
        setLoadMoreError(null);
      }

      const offset = append
        ? pagination.current.nextOffset
        : 0;

      const controller = new AbortController();

      activeRequest.current = controller;

      const token = getToken();

      let timedOut = false;

      const timeout = setTimeout(() => {
        timedOut = true;
        controller.abort();
      }, FEED_TIMEOUT_MS);

      function isCurrentRequest() {
        return activeRequest.current === controller;
      }

      try {
        const data = await getFeed({
          limit: FEED_PAGE_SIZE,
          offset,
          signal: controller.signal,
        });

        if (
          !isCurrentRequest() ||
          getToken() !== token
        ) {
          return false;
        }

        if (timedOut) {
          throw new ApiError(
            "Loading posts timed out. Please try again."
          );
        }

        const incoming = validateFeedResponse(data);

        if (incoming.length > FEED_PAGE_SIZE) {
          throw new ApiError(
            "Invalid post feed response.",
            200
          );
        }

        const nextPagination = getFeedPagination(
          offset,
          incoming.length
        );

        pagination.current = nextPagination;

        setHasMore(nextPagination.hasMore);

        setPosts(previous =>
          mergeFeedPosts(
            append ? previous : [],
            incoming
          )
        );

        return true;
      } catch (requestError) {
        if (
          !isCurrentRequest() ||
          getToken() !== token
        ) {
          return false;
        }

        if (controller.signal.aborted && !timedOut) {
          return false;
        }

        // A 401 from the protected feed indicates
        // that the current session is no longer valid.
        if (
          !timedOut &&
          requestError instanceof ApiError &&
          requestError.status === 401
        ) {
          logout();
          return false;
        }

        const message = timedOut
          ? "Loading posts timed out. Please try again."
          : requestError?.message ||
            "Unable to load posts. Please try again.";

        if (append) {
          setLoadMoreError(message);
        } else {
          setError(message);
        }

        return false;
      } finally {
        clearTimeout(timeout);

        if (isCurrentRequest()) {
          activeRequest.current = null;

          setLoading(false);
          setLoadingMore(false);
        }
      }
    },
    [cancelRequest, logout]
  );

  // Load the initial feed and cancel on unmount.
  useEffect(() => {
    void fetchPage();

    return cancelRequest;
  }, [fetchPage, cancelRequest]);

  // Reload from the first page.
  const refresh = useCallback(
    () => fetchPage(),
    [fetchPage]
  );

  // Continue from the current pagination offset.
  const loadMore = useCallback(
    () => fetchPage({ append: true }),
    [fetchPage]
  );

  // Update the content of an existing post without
  // losing author information or engagement counts.
  const replacePost = useCallback(updatedPost => {
    if (
      !Number.isInteger(updatedPost?.post_id) ||
      typeof updatedPost.content !== "string"
    ) {
      return;
    }

    setPosts(previous =>
      previous.map(post =>
        post.post_id === updatedPost.post_id
          ? {
              ...post,
              content: updatedPost.content,
            }
          : post
      )
    );
  }, []);

  const updateEngagement = useCallback(updatedPost => {
    if (
      !Number.isInteger(updatedPost?.post_id) ||
      !Number.isInteger(updatedPost.like_count) ||
      updatedPost.like_count < 0 ||
      !Number.isInteger(updatedPost.comment_count) ||
      updatedPost.comment_count < 0 ||
      typeof updatedPost.liked_by_me !== "boolean"
    ) {
      return;
    }

    setPosts(previous =>
      previous.map(post =>
        post.post_id === updatedPost.post_id
          ? {
              ...post,
              like_count: updatedPost.like_count,
              comment_count: updatedPost.comment_count,
              liked_by_me: updatedPost.liked_by_me,
            }
          : post
      )
    );
  }, []);

  return {
    posts,
    loading,
    loadingMore,
    error,
    loadMoreError,
    hasMore,
    refresh,
    loadMore,
    replacePost,
    updateEngagement,
  };
}
