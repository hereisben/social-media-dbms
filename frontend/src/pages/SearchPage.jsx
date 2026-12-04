import { useRef, useState, useEffect } from "react";
import { Link } from "react-router-dom";

import Avatar from "../components/ui/Avatar.jsx";
import ContentState from "../components/ui/ContentState.jsx";

import { searchUsers } from "../api/users.js";
import { searchPosts } from "../api/posts.js";
import { useAuth } from "../hooks/useAuth.js";
import { formatPostDate } from "../utils/postUtils.js";

import "../styles/social.css";

export default function SearchPage() {
  const { logout } = useAuth();

  const [query, setQuery] = useState("");
  const [type, setType] = useState("users");
  const [results, setResults] = useState([]);
  const [searched, setSearched] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const request = useRef(null);

  useEffect(() => {
    return () => {
      const controller = request.current;
      request.current = null;
      controller?.abort();
    };
  }, []);

  function changeType(nextType) {
    if (type === nextType) return;

    request.current?.abort();
    request.current = null;

    setType(nextType);
    setResults([]);
    setSearched(false);
    setLoading(false);
    setError(null);
  }

  async function handleSearch(event) {
    event.preventDefault();

    const text = query.trim();

    if (!text) return;

    request.current?.abort();

    const controller = new AbortController();
    request.current = controller;

    setLoading(true);
    setSearched(true);
    setResults([]);
    setError(null);

    try {
      const search = type === "users"
        ? searchUsers
        : searchPosts;

      const data = await search(text, {
        limit: 20,
        signal: controller.signal,
      });

      if (request.current !== controller) return;

      setResults(data[type] || []);
    } catch (err) {
      if (request.current !== controller ||
          controller.signal.aborted) return;

      if (err.status === 401) {
        logout();
        return;
      }

      setError(err.message || "Search failed.");
    } finally {
      if (request.current === controller) {
        request.current = null;
        setLoading(false);
      }
    }
  }

  return (
    <section className="feed-page">
      <header className="feed-page-header">
        <h1>Search</h1>
        <p>Find people and posts in your community.</p>
      </header>

      <section className="post-card">
        <div className="social-search-tabs">
          {["users", "posts"].map(item => (
            <button
              key={item}
              type="button"
              className={
                `social-tab${type === item ? " active" : ""}`
              }
              aria-pressed={type === item}
              onClick={() => changeType(item)}
            >
              {item === "users" ? "Users" : "Posts"}
            </button>
          ))}
        </div>

        <form
          className="social-search-form"
          onSubmit={handleSearch}
        >
          <input
            aria-label={`Search ${type}`}
            placeholder={`Search ${type}...`}
            value={query}
            maxLength={2000}
            onChange={event => setQuery(event.target.value)}
          />

          <button
            type="submit"
            className="post-composer-submit"
            disabled={!query.trim() || loading}
          >
            Search
          </button>
        </form>
      </section>

      {loading ? (
        <ContentState
          type="loading"
          title="Searching..."
        />
      ) : error ? (
        <ContentState
          type="error"
          title="Search failed"
          description={error}
        />
      ) : searched && results.length === 0 ? (
        <ContentState
          type="empty"
          title="No results found"
          description="Try a different search term."
        />
      ) : searched ? (
        <section className="feed-section">
          <h2>{results.length} results</h2>

          <div className="feed-post-list">
            {type === "users" ? results.map(item => (
              <article
                className="post-card social-result"
                key={item.user_id}
              >
                <Avatar username={item.username} size={44} />

                <div className="social-result-info">
                  <Link to={`/profile/${item.user_id}`}>
                    {item.username}
                  </Link>
                  <p>{item.bio || "No bio provided."}</p>
                </div>

                <Link
                  className="post-details-link"
                  to={`/profile/${item.user_id}`}
                >
                  View profile
                </Link>
              </article>
            )) : results.map(item => (
              <article
                className="post-card"
                key={item.post_id}
              >
                <strong>{item.username}</strong>

                <span className="post-date">
                  {formatPostDate(item.created_at)}
                </span>

                <div className="post-content">
                  {item.content}
                </div>

                <Link
                  className="post-details-link"
                  to={`/posts/${item.post_id}`}
                >
                  View post
                </Link>
              </article>
            ))}
          </div>
        </section>
      ) : (
        <ContentState
          type="empty"
          icon="search"
          title="Find something"
          description="Enter a keyword to search users or posts."
        />
      )}
    </section>
  );
}
