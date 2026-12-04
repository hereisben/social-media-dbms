import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import ContentState from "../components/ui/ContentState.jsx";
import { useAuth } from "../hooks/useAuth.js";

import {
  getTopPosts,
  getActiveUsers,
  getUsersWithoutPosts,
} from "../api/reports.js";

import "../styles/social.css";

export default function ReportsPage() {
  const { logout } = useAuth();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    async function load() {
      setLoading(true);
      setError(null);

      try {
        const options = {
          limit: 20,
          signal: controller.signal,
        };

        const [top, active, inactive] = await Promise.all([
          getTopPosts(options),
          getActiveUsers(options),
          getUsersWithoutPosts(options),
        ]);

        if (controller.signal.aborted) return;

        setData({
          topPosts: top.posts,
          activeUsers: active.users,
          inactiveUsers: inactive.users,
        });
      } catch (err) {
        if (controller.signal.aborted) return;

        if (err.status === 401) logout();
        else setError(err.message || "Unable to load reports.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    void load();

    return () => controller.abort();
  }, [revision, logout]);

  return (
    <section className="feed-page">
      <header className="feed-page-header">
        <h1>Community Reports</h1>
        <p>Explore activity and engagement across the community.</p>

        <button
          className="post-edit-cancel-button"
          disabled={loading}
          onClick={() => setRevision(value => value + 1)}
        >
          Refresh reports
        </button>
      </header>

      {loading ? (
        <ContentState type="loading" title="Loading reports..." />
      ) : error ? (
        <ContentState
          type="error"
          title="Unable to load reports"
          description={error}
          onRetry={() => setRevision(value => value + 1)}
        />
      ) : data && (
        <>
          <section className="post-card report-section">
            <h2>Most Liked Posts</h2>
            <p>Posts ranked by total likes.</p>

            <div className="report-table-wrapper">
              <table className="report-table">
                <thead>
                  <tr>
                    <th>Rank</th>
                    <th>Author</th>
                    <th>Post</th>
                    <th>Likes</th>
                  </tr>
                </thead>
                <tbody>
                  {data.topPosts.map((post, index) => (
                    <tr key={post.post_id}>
                      <td>{index + 1}</td>
                      <td>{post.username}</td>
                      <td>
                        <Link to={`/posts/${post.post_id}`}>
                          {post.content}
                        </Link>
                      </td>
                      <td>{post.like_count}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {!data.topPosts.length && <p>No posts found.</p>}
          </section>

          <section className="post-card report-section">
            <h2>Most Active Users</h2>
            <p>Users ranked by combined posts and comments.</p>

            <div className="report-table-wrapper">
              <table className="report-table">
                <thead>
                  <tr>
                    <th>Rank</th>
                    <th>Username</th>
                    <th>Posts</th>
                    <th>Comments</th>
                    <th>Total activity</th>
                  </tr>
                </thead>
                <tbody>
                  {data.activeUsers.map((user, index) => (
                    <tr key={user.user_id}>
                      <td>{index + 1}</td>
                      <td>
                        <Link to={`/profile/${user.user_id}`}>
                          {user.username}
                        </Link>
                      </td>
                      <td>{user.posts}</td>
                      <td>{user.comments}</td>
                      <td>{user.activity}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {!data.activeUsers.length && <p>No users found.</p>}
          </section>

          <section className="post-card report-section">
            <h2>Users Without Posts</h2>
            <p>Registered users who have not published a post.</p>

            <div className="report-table-wrapper">
              <table className="report-table">
                <thead>
                  <tr>
                    <th>User ID</th>
                    <th>Username</th>
                  </tr>
                </thead>
                <tbody>
                  {data.inactiveUsers.map(user => (
                    <tr key={user.user_id}>
                      <td>{user.user_id}</td>
                      <td>
                        <Link to={`/profile/${user.user_id}`}>
                          {user.username}
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {!data.inactiveUsers.length && (
              <p>All returned users have published posts.</p>
            )}
          </section>
        </>
      )}
    </section>
  );
}
