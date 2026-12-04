import { useEffect, useRef, useState } from "react";
import { useAuth } from "../../hooks/useAuth.js";

import {
  getFriendshipStatus,
  sendFriendRequest,
  acceptFriendRequest,
  declineFriendRequest,
  removeFriendship,
} from "../../api/friendships.js";

export default function FriendshipActions({ userId, onChanged }) {
  const { user, logout } = useAuth();

  const [relationship, setRelationship] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const guard = useRef(false);
  const self = userId === user?.user_id;

  useEffect(() => {
    if (self) return;

    const controller = new AbortController();

    async function load() {
      setLoading(true);
      setError(null);

      try {
        const data = await getFriendshipStatus(userId, {
          signal: controller.signal,
        });

        if (!controller.signal.aborted) {
          setRelationship(data.relationship);
        }
      } catch (err) {
        if (controller.signal.aborted) return;

        if (err.status === 401) logout();
        else setError(err.message);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    void load();

    return () => controller.abort();
  }, [userId, self, logout]);

  async function act(action) {
    if (guard.current || self) return;

    guard.current = true;
    setBusy(true);
    setError(null);

    try {
      await action(userId);

      const data = await getFriendshipStatus(userId);
      setRelationship(data.relationship);

      onChanged?.();
    } catch (err) {
      if (err.status === 401) logout();
      else setError(err.message || "Request failed.");
    } finally {
      guard.current = false;
      setBusy(false);
    }
  }

  if (self) return null;

  if (loading) return <p>Loading friendship status...</p>;

  const status = relationship?.status;
  const incoming = relationship?.receiver_id === user?.user_id;

  function button(label, action) {
    return (
      <button
        type="button"
        className="post-edit-cancel-button"
        disabled={busy}
        onClick={() => act(action)}
      >
        {label}
      </button>
    );
  }

  return (
    <div className="friendship-actions">
      {error && (
        <p className="post-composer-error" role="alert">
          {error}
        </p>
      )}

      <div className="engagement-actions">
        {!relationship && !error &&
          button("Add friend", sendFriendRequest)}

        {status === "pending" && incoming && (
          <>
            {button("Accept request", acceptFriendRequest)}
            {button("Decline request", declineFriendRequest)}
          </>
        )}

        {status === "pending" && !incoming && (
          <>
            <span>Request pending</span>
            {button("Cancel request", removeFriendship)}
          </>
        )}

        {status === "accepted" && (
          <>
            <span>Friends</span>
            {button("Remove friend", removeFriendship)}
          </>
        )}

        {status === "declined" && (
          <>
            <span>Request declined</span>
            {button("Clear request", removeFriendship)}
          </>
        )}
      </div>
    </div>
  );
}
