import EditablePostCard from "../components/posts/EditablePostCard.jsx";
import PostComposer from "../components/posts/PostComposer.jsx";
import ContentState from "../components/ui/ContentState.jsx";
import Icon from "../components/ui/Icon.jsx";

import { useAuth } from "../hooks/useAuth.js";
import { useFeed } from "../hooks/useFeed.js";

import "../styles/posts.css";

export default function HomeFeedPage() {
  const { user } = useAuth();

  const {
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
  } = useFeed();

  return (
    <section
      className="feed-page"
      aria-labelledby="feed-heading"
    >
      <header className="feed-page-header">
        <h1 id="feed-heading">Home Feed</h1>

        <p>
          See what's happening in your community.
        </p>
      </header>

      <PostComposer onCreated={refresh} />

      <section
        className="feed-section"
        aria-labelledby="latest-posts-heading"
      >
        <header className="feed-section-header">
          <h2 id="latest-posts-heading">
            Latest posts
          </h2>

          <div className="feed-header-actions">
            <span className="feed-sort-label">
              Newest first
            </span>

            <button
              type="button"
              className="feed-refresh-button"
              onClick={refresh}
              disabled={loading || loadingMore}
            >
              Refresh
            </button>
          </div>
        </header>

        {loading ? (
          <ContentState
            type="loading"
            title="Loading posts..."
            description="Please wait while we retrieve the latest posts."
          />
        ) : error ? (
          <ContentState
            type="error"
            title="Unable to load posts"
            description={error}
            onRetry={refresh}
          />
        ) : posts.length === 0 ? (
          <ContentState
            type="empty"
            title="No posts yet"
            description="Be the first to share something with your community."
          />
        ) : (
          <>
            <div className="feed-post-list">
              {posts.map(post => (
                <EditablePostCard
                  key={post.post_id}
                  post={post}
                  currentUser={user}
                  onUpdated={replacePost}
                  onDeleted={refresh}
                  inlineEngagement
                  onEngagementChanged={updateEngagement}
                />
              ))}
            </div>

            <div className="feed-pagination">
              <p
                className="feed-post-count"
                role="status"
                aria-live="polite"
              >
                Showing {posts.length}{" "}
                {posts.length === 1 ? "post" : "posts"}
              </p>

              {loadMoreError && (
                <ContentState
                  type="error"
                  title="Unable to load more posts"
                  description={loadMoreError}
                  onRetry={loadMore}
                />
              )}

              {hasMore && !loadMoreError && (
                <button
                  type="button"
                  className="feed-load-more-button"
                  onClick={loadMore}
                  disabled={loadingMore}
                  aria-busy={loadingMore}
                >
                  {loadingMore && (
                    <Icon
                      name="loader"
                      size={18}
                      className="content-state-spinner"
                    />
                  )}

                  {loadingMore
                    ? "Loading more posts..."
                    : "Load more posts"}
                </button>
              )}

              {!hasMore && !loadingMore && (
                <p className="feed-end-message">
                  You're all caught up.
                </p>
              )}
            </div>
          </>
        )}
      </section>
    </section>
  );
}
