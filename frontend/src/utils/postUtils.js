export const MAX_POST_LENGTH = 2000;

export function validatePostContent(content) {
  if (
    typeof content !== "string" ||
    !content.trim()
  ) {
    return "Please enter some content.";
  }

  if (content.trim().length > MAX_POST_LENGTH) {
    return "Post content must not exceed 2000 characters.";
  }

  return null;
}

export function isPostOwner(post, user) {
  return (
    Number.isInteger(post?.user_id) &&
    post.user_id > 0 &&
    Number.isInteger(user?.user_id) &&
    post.user_id === user.user_id
  );
}

export function formatPostDate(value) {
  if (
    typeof value !== "string" ||
    !value.trim()
  ) {
    return "Unknown date";
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Unknown date";
  }

  return new Intl.DateTimeFormat("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

export function formatPostCount(value, label) {
  const count =
    Number.isInteger(value) && value >= 0
      ? value
      : 0;

  return `${count} ${label}${count === 1 ? "" : "s"}`;
}
