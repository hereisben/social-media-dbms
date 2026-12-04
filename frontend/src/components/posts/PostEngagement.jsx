import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";

import Avatar from "../ui/Avatar.jsx";
import ContentState from "../ui/ContentState.jsx";

import {
  getComments,
  createComment,
  updateComment,
  deleteComment,
} from "../../api/comments.js";

import {
  getLikers,
  likePost,
  unlikePost,
} from "../../api/likes.js";

import { getPostDetails } from "../../api/posts.js";
import { useAuth } from "../../hooks/useAuth.js";
import { formatPostDate } from "../../utils/postUtils.js";

export default function PostEngagement({ post, onChanged }) {
  const { user, logout } = useAuth();

  const [comments, setComments] = useState([]);
  const [likers, setLikers] = useState([]);
  const [showLikers, setShowLikers] = useState(false);
  const [draft, setDraft] = useState("");
  const [editingId, setEditingId] = useState(null);
  const [editDraft, setEditDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [retry, setRetry] = useState(0);

  const guard = useRef(false);
  const active = useRef(false);
  const postId = post.post_id;

  useEffect(() => {
    active.current = true;
    const controller = new AbortController();

    async function load() {
      setLoading(true);
      setError(null);

      try {
        const [commentData, likeData] = await Promise.all([
          getComments(postId, { signal: controller.signal }),
          getLikers(postId, { signal: controller.signal }),
        ]);

        if (controller.signal.aborted) return;

        setComments(commentData.comments);
        setLikers(likeData.likers);
      } catch (err) {
        if (controller.signal.aborted) return;

        if (err.status === 401) logout();
        else setError(err.message);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    void load();

    return () => {
      active.current = false;
      controller.abort();
    };
  }, [postId, retry, logout]);

  async function refresh() {
    const [commentData, likeData, postData] =
      await Promise.all([
        getComments(postId),
        getLikers(postId),
        getPostDetails(postId),
      ]);

    if (!active.current) return;

    setComments(commentData.comments);
    setLikers(likeData.likers);
    onChanged(postData.post);
  }

  async function mutate(action, afterSuccess) {
    if (guard.current || loading) return;

    guard.current = true;
    setBusy(true);
    setError(null);

    let saved = false;

    try {
      await action();
      saved = true;

      if (!active.current) return;

      afterSuccess?.();
      await refresh();
    } catch (err) {
      if (!active.current) return;

      if (err.status === 401) {
        logout();
      } else {
        setError(saved
          ? "Change saved. Refresh the page to update the display."
          : err.message || "Request failed.");
      }
    } finally {
      guard.current = false;

      if (active.current) setBusy(false);
    }
  }

  function submitComment(event) {
    event.preventDefault();

    const content = draft.trim();

    if (!content || content.length > 1000) return;

    void mutate(
      () => createComment(postId, content),
      () => setDraft("")
    );
  }

  function saveComment(event) {
    event.preventDefault();

    const content = editDraft.trim();

    if (!content || content.length > 1000) return;

    void mutate(
      () => updateComment(editingId, content),
      () => {
        setEditingId(null);
        setEditDraft("");
      }
    );
  }

  const liked = likers.some(
    item => item.user_id === user?.user_id
  );

  return (
    <section className="post-card post-engagement-panel">
      <h2>Likes</h2>

      <div className="engagement-actions">
        <button
          type="button"
          className="post-composer-submit engagement-like"
          disabled={busy || loading}
          aria-pressed={liked}
          onClick={() => mutate(
            () => liked ? unlikePost(postId) : likePost(postId)
          )}
        >
          {liked ? "Unlike" : "Like"}
        </button>

        <button
          type="button"
          className="post-edit-cancel-button engagement-view-likers"
          onClick={() => setShowLikers(value => !value)}
        >
          {showLikers ? "Hide likes" : `View likes (${likers.length})`}
        </button>
      </div>

      {showLikers && (
        <div className="engagement-likers">
          {likers.length === 0 && <p>No likes yet.</p>}

          {likers.map(item => (
            <Link
              key={item.user_id}
              to={`/profile/${item.user_id}`}
            >
              {item.username}
            </Link>
          ))}
        </div>
      )}

      <h2>Comments ({comments.length})</h2>

      {error && (
        <p className="post-composer-error" role="alert">
          {error}
        </p>
      )}

      <button
        type="button"
        className="post-edit-cancel-button engagement-refresh"
        disabled={busy || loading}
        onClick={() => {
          if (!comments.length && error) {
            setRetry(value => value + 1);
          } else {
            void mutate(() => Promise.resolve());
          }
        }}
      >
        Refresh engagement
      </button>

      {loading ? (
        <ContentState type="loading" title="Loading comments..." />
      ) : (
        <>
          <form
            className="engagement-comment-form"
            onSubmit={submitComment}
          >
            <textarea
              className="post-composer-textarea"
              aria-label="Write a comment"
              placeholder="Write a comment..."
              rows={3}
              maxLength={1000}
              value={draft}
              disabled={busy}
              onChange={event => setDraft(event.target.value)}
            />

            <button
              type="submit"
              className="post-composer-submit"
              disabled={busy || !draft.trim()}
            >
              Comment
            </button>
          </form>

          {comments.length === 0 && (
            <p>No comments yet. Start the conversation.</p>
          )}

          <div className="engagement-comments">
            {comments.map(comment => {
              const owned = comment.user_id === user?.user_id;
              const canDelete = owned ||
                post.user_id === user?.user_id;

              return (
                <article
                  className="engagement-comment"
                  data-comment-id={comment.comment_id}
                  key={comment.comment_id}
                >
                  <div className="engagement-comment-header">
                    <Avatar username={comment.username} size={36} />

                    <div>
                      <Link to={`/profile/${comment.user_id}`}>
                        {comment.username}
                      </Link>
                      <div className="post-date">
                        {formatPostDate(comment.created_at)}
                      </div>
                    </div>
                  </div>

                  {editingId === comment.comment_id ? (
                    <form
                      className="engagement-edit-form"
                      onSubmit={saveComment}
                    >
                      <textarea
                        className="post-composer-textarea"
                        aria-label="Edit comment"
                        rows={3}
                        maxLength={1000}
                        value={editDraft}
                        disabled={busy}
                        onChange={event =>
                          setEditDraft(event.target.value)}
                      />

                      <div className="engagement-actions">
                        <button
                          type="button"
                          className="post-edit-cancel-button"
                          disabled={busy}
                          onClick={() => setEditingId(null)}
                        >
                          Cancel
                        </button>

                        <button
                          type="submit"
                          className="post-composer-submit"
                          disabled={busy || !editDraft.trim()}
                        >
                          Save
                        </button>
                      </div>
                    </form>
                  ) : (
                    <div className="engagement-comment-content">
                      {comment.content}
                    </div>
                  )}

                  {editingId !== comment.comment_id && (
                    <div className="engagement-actions">
                      {owned && (
                        <button
                          type="button"
                          className="post-action-button comment-edit"
                          disabled={busy}
                          onClick={() => {
                            setEditingId(comment.comment_id);
                            setEditDraft(comment.content);
                          }}
                        >
                          Edit
                        </button>
                      )}

                      {canDelete && (
                        <button
                          type="button"
                          className="post-action-button post-delete-button comment-delete"
                          disabled={busy}
                          onClick={() => {
                            if (window.confirm("Delete this comment?")) {
                              void mutate(
                                () => deleteComment(comment.comment_id)
                              );
                            }
                          }}
                        >
                          Delete
                        </button>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </>
      )}
    </section>
  );
}
