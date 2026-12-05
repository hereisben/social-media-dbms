import { useRef, useState } from "react";

import PostCard from "./PostCard.jsx";
import Icon from "../ui/Icon.jsx";

import { updatePost, deletePost } from "../../api/posts.js";
import { ApiError, getToken } from "../../api/client.js";
import { useAuth } from "../../hooks/useAuth.js";

import {
  MAX_POST_LENGTH,
  isPostOwner,
  validatePostContent,
} from "../../utils/postUtils.js";

export default function EditablePostCard({
  post,
  currentUser,
  onUpdated,
  onDeleted,
  inlineEngagement = false,
  onEngagementChanged,
}) {
  const { logout } = useAuth();

  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);

  const saveGuard = useRef(false);

  const [confirmingDelete, setConfirmingDelete] =
    useState(false);

  const [deleting, setDeleting] = useState(false);

  const [deleteError, setDeleteError] =
    useState(null);

  const [deleted, setDeleted] = useState(false);

  const deleteGuard = useRef(false);

  const owned = isPostOwner(post, currentUser);

  const length = draft.trim().length;
  const validationError = validatePostContent(draft);
  const unchanged = draft.trim() === post.content;
  const overLimit = length > MAX_POST_LENGTH;

  function startEditing() {
    if (
      !owned ||
      saveGuard.current ||
      deleteGuard.current ||
      confirmingDelete ||
      deleted
    ) {
      return;
    }

    setDraft(post.content);
    setError(null);
    setSuccess(null);
    setEditing(true);
  }

  function cancelEditing() {
    if (saveGuard.current) {
      return;
    }

    setEditing(false);
    setDraft("");
    setError(null);
  }

  async function handleSave(event) {
    event.preventDefault();

    if (
      !owned ||
      !editing ||
      saveGuard.current ||
      deleteGuard.current ||
      confirmingDelete ||
      deleted
    ) {
      return;
    }

    const invalidContent = validatePostContent(draft);

    if (invalidContent) {
      setError(invalidContent);
      return;
    }

    const content = draft.trim();

    if (content === post.content) {
      return;
    }

    saveGuard.current = true;

    setSaving(true);
    setError(null);
    setSuccess(null);

    const token = getToken();

    try {
      const data = await updatePost(
        post.post_id,
        content
      );

      if (getToken() !== token) {
        return;
      }

      if (
        data?.post?.post_id !== post.post_id ||
        typeof data.post.content !== "string" ||
        data.post.content !== content
      ) {
        throw new ApiError(
          "Unable to verify the updated post. Refresh the feed.",
          200
        );
      }

      if (typeof onUpdated === "function") {
        onUpdated(data.post);
      }

      setEditing(false);
      setDraft("");
      setSuccess("Post updated successfully.");

    } catch (requestError) {
      if (getToken() !== token) {
        return;
      }

      if (
        requestError instanceof ApiError &&
        requestError.status === 401
      ) {
        logout();
        return;
      }

      setError(
        requestError?.message ||
        "Unable to update your post. Please try again."
      );

    } finally {
      saveGuard.current = false;
      setSaving(false);
    }
  }

  function startDeleting() {
    if (
      !owned ||
      editing ||
      saveGuard.current ||
      deleteGuard.current ||
      deleted
    ) {
      return;
    }

    setSuccess(null);
    setDeleteError(null);
    setConfirmingDelete(true);
  }

  function cancelDeleting() {
    if (deleteGuard.current) {
      return;
    }

    setConfirmingDelete(false);
    setDeleteError(null);
  }

  async function handleDelete(event) {
    event.preventDefault();

    if (
      !owned ||
      !confirmingDelete ||
      editing ||
      saveGuard.current ||
      deleteGuard.current ||
      deleted
    ) {
      return;
    }

    deleteGuard.current = true;

    setDeleting(true);
    setDeleteError(null);

    const token = getToken();

    try {
      try {
        await deletePost(post.post_id);
      } catch (requestError) {
        if (getToken() !== token) {
          return;
        }

        if (
          requestError instanceof ApiError &&
          requestError.status === 401
        ) {
          logout();
          return;
        }

        setDeleteError(
          requestError?.message ||
          "Unable to delete your post. Please try again."
        );

        return;
      }

      if (getToken() !== token) {
        return;
      }

      setDeleted(true);
      setConfirmingDelete(false);

      if (typeof onDeleted === "function") {
        try {
          await onDeleted(post.post_id);
        } catch {
          // Deletion succeeded. Do not retry the mutation
          // because a subsequent feed refresh failed.
        }
      }
    } finally {
      deleteGuard.current = false;
      setDeleting(false);
    }
  }

  if (deleted) {
    return (
      <p
        className="post-composer-success"
        role="status"
      >
        Post deleted successfully. Refresh the feed if needed.
      </p>
    );
  }

  return (
    <div className="editable-post-card">
      <PostCard
        post={post}
        currentUser={currentUser}
        onEdit={
          owned && !editing && !confirmingDelete
            ? startEditing
            : undefined
        }
        onDelete={
          owned && !editing && !confirmingDelete
            ? startDeleting
            : undefined
        }
        busy={saving || deleting}
        inlineEngagement={inlineEngagement}
        onEngagementChanged={onEngagementChanged}
      />

      {confirmingDelete && owned && (
        <form
          className="post-card post-delete-confirmation"
          onSubmit={handleDelete}
          aria-label="Confirm post deletion"
          noValidate
        >
          <div className="post-delete-heading">
            <Icon name="alert" size={22} />

            <h3>Delete this post?</h3>
          </div>

          <p className="post-delete-description">
            This post and its associated comments and
            likes will be permanently deleted.
            This action cannot be undone.
          </p>

          {deleteError && (
            <p
              className="post-composer-error post-delete-error"
              role="alert"
            >
              {deleteError}
            </p>
          )}

          <div className="post-delete-actions">
            <button
              type="button"
              className="post-edit-cancel-button post-delete-cancel-button"
              disabled={deleting}
              onClick={cancelDeleting}
            >
              Cancel
            </button>

            <button
              type="submit"
              className="post-delete-confirm-button"
              disabled={deleting}
              aria-busy={deleting}
            >
              {deleting && (
                <Icon
                  name="loader"
                  size={18}
                  className="content-state-spinner"
                />
              )}

              {deleting ? "Deleting..." : "Delete post"}
            </button>
          </div>
        </form>
      )}

      {editing && owned && (
        <form
          className="post-card post-edit-form"
          onSubmit={handleSave}
          aria-label="Edit post"
          noValidate
        >
          <label
            className="post-edit-label"
            htmlFor={`edit-post-${post.post_id}`}
          >
            Edit post
          </label>

          <textarea
            id={`edit-post-${post.post_id}`}
            className="post-composer-textarea post-edit-textarea"
            aria-describedby={`edit-count-${post.post_id}`}
            aria-invalid={Boolean(validationError)}
            value={draft}
            rows={4}
            disabled={saving}
            onChange={event => {
              setDraft(event.target.value);
              setError(null);
            }}
          />

          {overLimit && !error && (
            <p
              className="post-composer-error"
              role="alert"
            >
              {validationError}
            </p>
          )}

          {error && (
            <p
              className="post-composer-error"
              role="alert"
            >
              {error}
            </p>
          )}

          <div className="post-composer-footer">
            <span
              id={`edit-count-${post.post_id}`}
              className={
                `post-character-count${
                  overLimit ? " is-over-limit" : ""
                }`
              }
            >
              {length.toLocaleString("en-US")}
              {" / "}
              {MAX_POST_LENGTH.toLocaleString("en-US")}
              {" characters"}
            </span>

            <div className="post-edit-actions">
              <button
                type="button"
                className="post-edit-cancel-button"
                disabled={saving}
                onClick={cancelEditing}
              >
                Cancel
              </button>

              <button
                type="submit"
                className="post-composer-submit post-edit-save-button"
                disabled={
                  saving ||
                  unchanged ||
                  Boolean(validationError)
                }
                aria-busy={saving}
              >
                {saving && (
                  <Icon
                    name="loader"
                    size={18}
                    className="content-state-spinner"
                  />
                )}

                {saving ? "Saving..." : "Save changes"}
              </button>
            </div>
          </div>
        </form>
      )}

      {success && (
        <p
          className="post-composer-success post-edit-success"
          role="status"
        >
          {success}
        </p>
      )}
    </div>
  );
}
