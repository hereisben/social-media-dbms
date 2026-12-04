import Icon from "./Icon.jsx";

import "../../styles/content-state.css";

const stateIcons = {
  loading: "loader",
  error: "alert",
  empty: "comment",
};

export default function ContentState({
  type = "empty",
  title,
  description,
  icon,
  onRetry,
  retryLabel = "Try again",
}) {
  const isLoading = type === "loading";
  const isError = type === "error";

  return (
    <div
      className={`content-state content-state-${type}`}
      role={isError ? "alert" : "status"}
      aria-live={isError ? undefined : "polite"}
      aria-busy={isLoading || undefined}
    >
      <span className="content-state-icon">
        <Icon
          name={icon || stateIcons[type] || "comment"}
          size={24}
          className={
            isLoading
              ? "content-state-spinner"
              : ""
          }
        />
      </span>

      {title && (
        <p className="content-state-title">
          {title}
        </p>
      )}

      {description && (
        <p className="content-state-description">
          {description}
        </p>
      )}

      {isError && typeof onRetry === "function" && (
        <button
          type="button"
          className="content-state-retry"
          onClick={onRetry}
        >
          {retryLabel}
        </button>
      )}
    </div>
  );
}
