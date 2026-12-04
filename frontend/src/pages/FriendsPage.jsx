import { useEffect, useState, useRef } from "react";
import { Link } from "react-router-dom";

import Avatar from "../components/ui/Avatar.jsx";
import ContentState from "../components/ui/ContentState.jsx";
import { useAuth } from "../hooks/useAuth.js";

import {
  getFriends,
  getIncomingRequests,
  getOutgoingRequests,
  getFriendSuggestions,
  sendFriendRequest,
  acceptFriendRequest,
  declineFriendRequest,
  removeFriendship,
} from "../api/friendships.js";

import "../styles/social.css";

const sections = [
  ["friends", "Friends"],
  ["incoming", "Incoming requests"],
  ["outgoing", "Sent requests"],
  ["suggestions", "People you may know"],
];

export default function FriendsPage() {
  const { logout } = useAuth();

  const [groups, setGroups] = useState(null);
  const [tab, setTab] = useState("friends");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [revision, setRevision] = useState(0);

  const guard = useRef(false);

  useEffect(() => {
    const controller = new AbortController();

    async function load() {
      setLoading(true);
      setError(null);

      try {
        const options = { signal: controller.signal };

        const [friends, incoming, outgoing, suggestions] =
          await Promise.all([
            getFriends(options),
            getIncomingRequests(options),
            getOutgoingRequests(options),
            getFriendSuggestions(options),
          ]);

        if (controller.signal.aborted) return;

        setGroups({
          friends: friends.friends,
          incoming: incoming.requests,
          outgoing: outgoing.requests,
          suggestions: suggestions.suggestions,
        });
      } catch (err) {
        if (controller.signal.aborted) return;

        if (err.status === 401) logout();
        else setError(err.message || "Unable to load friends.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    void load();

    return () => controller.abort();
  }, [revision, logout]);

  async function act(action, id) {
    if (guard.current) return;

    guard.current = true;
    setBusy(true);
    setError(null);

    try {
      await action(id);
      setRevision(value => value + 1);
    } catch (err) {
      if (err.status === 401) logout();
      else setError(err.message || "Request failed.");
    } finally {
      guard.current = false;
      setBusy(false);
    }
  }

  const people = groups?.[tab] || [];

  function actionButton(label, action, id) {
    return (
      <button
        type="button"
        className="post-edit-cancel-button"
        disabled={busy || loading}
        onClick={() => act(action, id)}
      >
        {label}
      </button>
    );
  }

  return (
    <section className="feed-page">
      <header className="feed-page-header">
        <h1>Friends</h1>
        <p>Manage your connections and friend requests.</p>
        <Link className="post-back-link" to="/search">
          Find people
        </Link>
      </header>

      <div className="social-search-tabs social-wrap">
        {sections.map(([key, label]) => (
          <button
            key={key}
            className={`social-tab${tab === key ? " active" : ""}`}
            aria-pressed={tab === key}
            onClick={() => setTab(key)}
          >
            {label}{groups ? ` (${groups[key].length})` : ""}
          </button>
        ))}
      </div>

      {error && (
        <ContentState
          type="error"
          title="Unable to complete request"
          description={error}
          onRetry={() => setRevision(value => value + 1)}
        />
      )}

      {loading ? (
        <ContentState type="loading" title="Loading friends..." />
      ) : !groups ? null : people.length === 0 ? (
        <ContentState
          type="empty"
          title={`No ${sections.find(([key]) => key === tab)[1].toLowerCase()}`}
        />
      ) : (
        <div className="feed-post-list">
          {people.map(person => (
            <article className="post-card social-result" key={person.user_id}>
              <Avatar username={person.username} size={44} />

              <div className="social-result-info">
                <Link to={`/profile/${person.user_id}`}>
                  {person.username}
                </Link>

                {person.bio && <p>{person.bio}</p>}

                {tab === "suggestions" && (
                  <p>{person.mutual_friends} mutual friends</p>
                )}
              </div>

              <div className="engagement-actions">
                {tab === "friends" &&
                  actionButton("Remove friend", removeFriendship, person.user_id)}

                {tab === "incoming" && (
                  <>
                    {actionButton("Accept", acceptFriendRequest, person.user_id)}
                    {actionButton("Decline", declineFriendRequest, person.user_id)}
                  </>
                )}

                {tab === "outgoing" &&
                  actionButton("Cancel request", removeFriendship, person.user_id)}

                {tab === "suggestions" &&
                  actionButton("Add friend", sendFriendRequest, person.user_id)}
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
