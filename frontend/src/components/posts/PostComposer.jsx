import { useRef, useState } from "react";

import Avatar from "../ui/Avatar.jsx";
import Icon from "../ui/Icon.jsx";

import { createPost } from "../../api/posts.js";
import { ApiError } from "../../api/client.js";
import { useAuth } from "../../hooks/useAuth.js";

import {
  MAX_POST_LENGTH,
  validatePostContent,
} from "../../utils/postUtils.js";

import "../../styles/posts.css";

export default function PostComposer({
  onCreated,
}) {
  const { user, logout } = useAuth();

  const [content, setContent] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);

  const submitGuard = useRef(false);

  const contentLength = content.trim().length;
  const validationError = validatePostContent(content);

  const isOverLimit =
    contentLength > MAX_POST_LENGTH;

  async function handleSubmit(event) {
    event.preventDefault();

    if (submitGuard.current) {
      return;
    }

    const invalidContent =
      validatePostContent(content);

    if (invalidContent) {
      setError(invalidContent);
      setSuccess(null);
      return;
    }

    submitGuard.current = true;

    setSubmitting(true);
    setError(null);
    setSuccess(null);

    try {
      try {
        await createPost(content.trim());
      } catch (requestError) {
        if (
          requestError instanceof ApiError &&
          requestError.status === 401
        ) {
          logout();
          return;
        }

        setError(
          requestError?.message ||
          "Unable to create your post. Please try again."
        );

        return;
      }

      setContent("");
      setSuccess("Post created successfully.");

      if (typeof onCreated === "function") {
        try {
          const refreshed = await onCreated();

          if (refreshed === false) {
            setSuccess(
              "Post created. Refresh the feed to see it."
            );
          }
        } catch {
          setSuccess(
            "Post created. Refresh the feed to see it."
          );
        }
      }
    } finally {
      submitGuard.current = false;
      setSubmitting(false);
    }
  }

  function handleContentChange(event) {
    setContent(event.target.value);
    setError(null);
    setSuccess(null);
  }

  return (
    <section
      className="post-card post-composer"
      aria-labelledby="composer-heading"
    >
      <h2 id="composer-heading">
        Create a post
      </h2>

      <form
        className="post-composer-form"
        onSubmit={handleSubmit}
        noValidate
      >
        <div className="post-composer-input-row">
          <Avatar
            username={user?.username}
            size={44}
          />

          <textarea
            id="post-content"
            name="content"
            className="post-composer-textarea"
            aria-label="Post content"
            aria-describedby="post-character-count"
            aria-invalid={isOverLimit}
            placeholder="What's on your mind?"
            rows={4}
            value={content}
            onChange={handleContentChange}
            disabled={submitting}
          />
        </div>

        {isOverLimit && (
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

        {success && (
          <p
            className="post-composer-success"
            role="status"
          >
            {success}
          </p>
        )}

        <div className="post-composer-footer">
          <span
            id="post-character-count"
            className={
              `post-character-count${
                isOverLimit ? " is-over-limit" : ""
              }`
            }
          >
            {contentLength.toLocaleString("en-US")}
            {" / "}
            {MAX_POST_LENGTH.toLocaleString("en-US")}
            {" characters"}
          </span>

          <button
            type="submit"
            className="post-composer-submit"
            disabled={
              submitting ||
              Boolean(validationError)
            }
            aria-busy={submitting}
          >
            {submitting && (
              <Icon
                name="loader"
                size={18}
                className="content-state-spinner"
              />
            )}

            {submitting ? "Posting..." : "Post"}
          </button>
        </div>
      </form>
    </section>
  );
}
