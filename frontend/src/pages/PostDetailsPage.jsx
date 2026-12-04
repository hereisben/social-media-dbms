import PostEngagement from "../components/posts/PostEngagement.jsx";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";

import EditablePostCard from "../components/posts/EditablePostCard.jsx";
import ContentState from "../components/ui/ContentState.jsx";

import { getPostDetails } from "../api/posts.js";
import { ApiError } from "../api/client.js";
import { useAuth } from "../hooks/useAuth.js";
import { isValidFeedPost } from "../utils/feedUtils.js";

import "../styles/posts.css";

export default function PostDetailsPage() {
  const { postId } = useParams();
  const { user, logout } = useAuth();

  const [post, setPost] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const [deleted, setDeleted] = useState(false);

  const id = Number(postId);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    async function loadPost() {
      setLoading(true);
      setError(null);
      setPost(null);
      setDeleted(false);

      try {
        if (
          !/^[1-9]\d*$/.test(postId) ||
          !Number.isInteger(id) ||
          id > 2147483647
        ) {
          throw new ApiError("Invalid post ID.", 400);
        }

        const data = await getPostDetails(id, {
          signal: controller.signal,
        });

        if (!active) return;

        if (
          !isValidFeedPost(data?.post) ||
          data.post.post_id !== id
        ) {
          throw new ApiError("Invalid post response.", 200);
        }

        setPost(data.post);
      } catch (err) {
        if (!active || controller.signal.aborted) return;

        if (err instanceof ApiError && err.status === 401) {
          logout();
          return;
        }

        setError({
          status: err.status,
          message: err.message || "Unable to load post.",
        });
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadPost();

    return () => {
      active = false;
      controller.abort();
    };
  }, [id, postId, attempt, logout]);

  function handleUpdated(updatedPost) {
    setPost(previous =>
      previous?.post_id === updatedPost.post_id
        ? { ...previous, content: updatedPost.content }
        : previous
    );
  }

  function handleDeleted() {
    setDeleted(true);
    setPost(null);
  }

  return (
    <section className="feed-page">
      <header className="feed-page-header">
        <Link className="post-back-link" to="/">
          &larr; Back to Home Feed
        </Link>

        <h1>Post Details</h1>
        <p>View a post and its engagement.</p>
      </header>

      {deleted ? (
        <ContentState
          type="empty"
          icon="check"
          title="Post deleted successfully"
          description="Return to Home Feed to see other posts."
        />
      ) : loading ? (
        <ContentState
          type="loading"
          title="Loading post..."
        />
      ) : error ? (
        <ContentState
          type="error"
          title={
            error.status === 404
              ? "Post not found"
              : "Unable to load post"
          }
          description={error.message}
          onRetry={
            [400, 404].includes(error.status)
              ? undefined
              : () => setAttempt(previous => previous + 1)
          }
        />
      ) : post ? (
        <>
          <EditablePostCard
            key={`post-${post.post_id}`}
            post={post}
            currentUser={user}
            onUpdated={handleUpdated}
            onDeleted={handleDeleted}
          />

          <PostEngagement
            key={`engagement-${post.post_id}`}
            post={post}
            onChanged={updatedPost => {
              setPost(previous =>
                previous?.post_id === updatedPost.post_id
                  ? {
                      ...previous,
                      like_count: updatedPost.like_count,
                      comment_count: updatedPost.comment_count,
                      liked_by_me: updatedPost.liked_by_me,
                    }
                  : previous
              );
            }}
          />
        </>
      ) : null}
    </section>
  );
}
