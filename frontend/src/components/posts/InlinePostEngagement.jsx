import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";

import Avatar from "../ui/Avatar.jsx";
import Icon from "../ui/Icon.jsx";

import { getComments, createComment } from "../../api/comments.js";
import { likePost, unlikePost } from "../../api/likes.js";
import { getPostDetails } from "../../api/posts.js";
import { getToken } from "../../api/client.js";
import { useAuth } from "../../hooks/useAuth.js";

import {
  formatPostCount,
  formatPostDate,
} from "../../utils/postUtils.js";

import { isValidFeedPost } from "../../utils/feedUtils.js";

export default function InlinePostEngagement({
  post,
  onChanged,
  showDetailsLink = true,
}) {
  const { logout } = useAuth();

  const [expanded, setExpanded] = useState(false);
  const [comments, setComments] = useState([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState(null);
  const [needsRefresh, setNeedsRefresh] = useState(false);

  const guard = useRef(false);
  const active = useRef(false);

  const postId = post.post_id;
  const liked = post.liked_by_me === true;
  const commentsId = `inline-comments-${postId}`;

  useEffect(() => {
    active.current = true;

    return () => {
      active.current = false;
    };
  }, []);

  async function run(action) {
    if (guard.current) return;

    guard.current = true;
    setBusy(true);
    setError(null);

    const token = getToken();
    let saved = false;

    const isCurrent = () =>
      active.current && getToken() === token;

    try {
      await action({
        isCurrent,
        markSaved: () => {
          saved = true;
        },
      });
    } catch (err) {
      if (!isCurrent()) return;

      if (err.status === 401) {
        logout();
      } else {
        if (saved) {
          setNeedsRefresh(true);
        }

        setError(
          saved
            ? "Change saved. Refresh engagement to update the display."
            : err.message || "Unable to complete the request."
        );
      }
    } finally {
      guard.current = false;

      if (isCurrent()) {
        setBusy(false);
      }
    }
  }

  async function refreshEngagement(isCurrent, includeComments) {
    const [postData, commentData] = await Promise.all([
      getPostDetails(postId),
      includeComments ? getComments(postId) : Promise.resolve(null),
    ]);

    if (!isCurrent()) return;

    if (
      !isValidFeedPost(postData?.post) ||
      postData.post.post_id !== postId
    ) {
      throw new Error("Invalid post response.");
    }

    if (includeComments && !Array.isArray(commentData?.comments)) {
      throw new Error("Invalid comment response.");
    }

    onChanged?.(postData.post);

    if (includeComments) {
      setComments(commentData.comments);
      setLoaded(true);
    }

    setNeedsRefresh(false);
  }

  function toggleLike() {
    if (guard.current || needsRefresh) return;

    void run(async ({ isCurrent, markSaved }) => {
      if (liked) {
        await unlikePost(postId);
      } else {
        await likePost(postId);
      }

      markSaved();

      if (isCurrent()) {
        await refreshEngagement(isCurrent, expanded);
      }
    });
  }

  function toggleComments() {
    if (guard.current) return;

    if (expanded) {
      setExpanded(false);
      return;
    }

    setExpanded(true);
    setLoaded(false);

    void run(async ({ isCurrent }) => {
      await refreshEngagement(isCurrent, true);
    });
  }

  function submitComment(event) {
    event.preventDefault();

    const content = draft.trim();

    if (
      guard.current ||
      needsRefresh ||
      !loaded ||
      !content ||
      content.length > 1000
    ) {
      return;
    }

    void run(async ({ isCurrent, markSaved }) => {
      await createComment(postId, content);
      markSaved();

      if (!isCurrent()) return;

      setDraft("");
      await refreshEngagement(isCurrent, true);
    });
  }

  function retryEngagement() {
    void run(async ({ isCurrent }) => {
      await refreshEngagement(isCurrent, expanded);
    });
  }

  return (
    <>
      <footer className="post-footer">
        <div className="post-engagement">
          <button
            type="button"
            className={`post-stat inline-like${liked ? " is-liked" : ""}`}
            data-liked={liked}
            aria-pressed={liked}
            aria-label={liked ? "Unlike post" : "Like post"}
            disabled={busy || needsRefresh}
            onClick={toggleLike}
          >
            <Icon name="heart" size={18} />
            <span>
              {formatPostCount(post.like_count, "like")}
            </span>
          </button>

          <button
            type="button"
            className="post-stat inline-comment-toggle"
            aria-expanded={expanded}
            aria-controls={expanded ? commentsId : undefined}
            disabled={busy}
            onClick={toggleComments}
          >
            <Icon name="comment" size={18} />
            <span>
              {formatPostCount(post.comment_count, "comment")}
            </span>
          </button>
        </div>

        {showDetailsLink && (
          <Link
            to={`/posts/${postId}`}
            className="post-details-link"
          >
            View post
          </Link>
        )}
      </footer>

      {error && (
        <div className="inline-engagement-error">
          <p className="post-composer-error" role="alert">
            {error}
          </p>

          <button
            type="button"
            className="post-edit-cancel-button"
            disabled={busy}
            onClick={retryEngagement}
          >
            Refresh engagement
          </button>
        </div>
      )}

      {expanded && (
        <section
          id={commentsId}
          className="inline-comments"
          aria-label="Post comments"
        >
          {busy && !loaded && (
            <p role="status">Loading comments...</p>
          )}

          {loaded && (
            <>
              {comments.length === 0 && (
                <p className="inline-comments-empty">
                  No comments yet. Start the conversation.
                </p>
              )}

              <div className="engagement-comments">
                {comments.map(comment => (
                  <article
                    key={comment.comment_id}
                    data-comment-id={comment.comment_id}
                    className="engagement-comment inline-comment"
                  >
                    <div className="engagement-comment-header">
                      <Avatar username={comment.username} size={32} />

                      <div>
                        <Link to={`/profile/${comment.user_id}`}>
                          {comment.username}
                        </Link>

                        <div className="post-date">
                          {formatPostDate(comment.created_at)}
                        </div>
                      </div>
                    </div>

                    <div className="engagement-comment-content">
                      {comment.content}
                    </div>
                  </article>
                ))}
              </div>

              <form
                className="engagement-comment-form inline-comment-form"
                onSubmit={submitComment}
              >
                <textarea
                  className="post-composer-textarea"
                  aria-label="Write a comment"
                  placeholder="Write a comment..."
                  rows={2}
                  maxLength={1000}
                  value={draft}
                  disabled={busy || needsRefresh}
                  onChange={event => setDraft(event.target.value)}
                />

                <button
                  type="submit"
                  className="post-composer-submit"
                  disabled={busy || needsRefresh || !draft.trim()}
                >
                  Comment
                </button>
              </form>
            </>
          )}
        </section>
      )}
    </>
  );
}
