import { Link } from "react-router-dom";

import Avatar from "../ui/Avatar.jsx";
import Icon from "../ui/Icon.jsx";
import InlinePostEngagement from "./InlinePostEngagement.jsx";

import {
  isPostOwner,
  formatPostDate,
  formatPostCount,
} from "../../utils/postUtils.js";

import "../../styles/posts.css";

export default function PostCard({
  post,
  currentUser,
  onEdit,
  onDelete,
  busy = false,
  showDetailsLink = true,
  inlineEngagement = false,
  onEngagementChanged,
}) {
  const owned = isPostOwner(post, currentUser);

  const canEdit =
    owned && typeof onEdit === "function";

  const canDelete =
    owned && typeof onDelete === "function";

  const liked = post.liked_by_me === true;

  const formattedDate =
    formatPostDate(post.created_at);

  return (
    <article
      className="post-card post-item"
      data-post-id={post.post_id}
      aria-label={`Post by ${post.username}`}
    >
      <header className="post-header">
        <Link
          to={`/profile/${post.user_id}`}
          className="post-author"
        >
          <Avatar
            username={post.username}
            size={44}
          />

          <div className="post-author-info">
            <span className="post-author-name">
              {post.username}
            </span>

            <time
              className="post-date"
              dateTime={
                formattedDate === "Unknown date"
                  ? undefined
                  : post.created_at
              }
            >
              {formattedDate}
            </time>
          </div>
        </Link>

        {(canEdit || canDelete) && (
          <div
            className="post-owner-actions"
            aria-label="Post management"
          >
            {canEdit && (
              <button
                type="button"
                className="post-action-button post-edit-button"
                disabled={busy}
                onClick={() => onEdit(post)}
              >
                Edit
              </button>
            )}

            {canDelete && (
              <button
                type="button"
                className="post-action-button post-delete-button"
                disabled={busy}
                onClick={() => onDelete(post)}
              >
                Delete
              </button>
            )}
          </div>
        )}
      </header>

      <div className="post-content">
        {post.content}
      </div>

      {inlineEngagement ? (
        <InlinePostEngagement
          key={post.post_id}
          post={post}
          onChanged={onEngagementChanged}
          showDetailsLink={showDetailsLink}
        />
      ) : (
      <footer className="post-footer">
        <div
          className="post-engagement"
          aria-label="Post engagement"
        >
          <span
            className={
              `post-stat${liked ? " is-liked" : ""}`
            }
            data-liked={liked}
          >
            <Icon name="heart" size={18} />

            <span>
              {formatPostCount(
                post.like_count,
                "like"
              )}
            </span>
          </span>

          <span className="post-stat">
            <Icon name="comment" size={18} />

            <span>
              {formatPostCount(
                post.comment_count,
                "comment"
              )}
            </span>
          </span>
        </div>

        {showDetailsLink && (
          <Link
            to={`/posts/${post.post_id}`}
            className="post-details-link"
          >
            View post
          </Link>
        )}
      </footer>
      )}
    </article>
  );
}
