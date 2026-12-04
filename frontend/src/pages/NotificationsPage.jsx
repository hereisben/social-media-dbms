import { useEffect, useRef, useState } from "react";

import ContentState from "../components/ui/ContentState.jsx";
import Icon from "../components/ui/Icon.jsx";

import { useAuth } from "../hooks/useAuth.js";
import { formatPostDate } from "../utils/postUtils.js";

import {
  getNotifications,
  getUnreadCount,
  markAllNotificationsRead,
  markNotificationRead,
  clearReadNotifications,
  deleteNotification,
} from "../api/notifications.js";

import "../styles/social.css";

export default function NotificationsPage() {
  const { logout } = useAuth();

  const [items, setItems] = useState([]);
  const [unread, setUnread] = useState(0);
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

        const [data, count] = await Promise.all([
          getNotifications({ ...options, limit: 100 }),
          getUnreadCount(options),
        ]);

        if (controller.signal.aborted) return;

        setItems(data.notifications);
        setUnread(count.unread);
      } catch (err) {
        if (controller.signal.aborted) return;

        if (err.status === 401) logout();
        else setError(err.message || "Unable to load notifications.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    void load();

    return () => controller.abort();
  }, [revision, logout]);

  async function act(action) {
    if (guard.current || loading) return;

    guard.current = true;
    setBusy(true);
    setError(null);

    try {
      await action();
      setRevision(value => value + 1);

      window.dispatchEvent(new Event("notifications-changed"));
    } catch (err) {
      if (err.status === 401) logout();
      else setError(err.message || "Request failed.");
    } finally {
      guard.current = false;
      setBusy(false);
    }
  }

  return (
    <section className="feed-page">
      <header className="feed-page-header">
        <h1>Notifications</h1>
        <p>{unread} unread notifications</p>
      </header>

      <div className="engagement-actions">
        <button
          className="post-edit-cancel-button"
          disabled={busy || loading || unread === 0}
          onClick={() => act(markAllNotificationsRead)}
        >
          Mark all as read
        </button>

        <button
          className="post-edit-cancel-button"
          disabled={busy || loading}
          onClick={() => act(clearReadNotifications)}
        >
          Clear read
        </button>

        <button
          className="post-edit-cancel-button"
          disabled={busy || loading}
          onClick={() => {
            setRevision(value => value + 1);
            window.dispatchEvent(new Event("notifications-changed"));
          }}
        >
          Refresh
        </button>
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
        <ContentState type="loading" title="Loading notifications..." />
      ) : items.length === 0 ? (
        <ContentState
          type="empty"
          icon="bell"
          title="No notifications"
        />
      ) : (
        <div className="feed-post-list">
          {items.map(item => (
            <article
              key={item.notification_id}
              data-notification-id={item.notification_id}
              className={`post-card social-notification${item.is_read ? "" : " unread"}`}
            >
              <div className="engagement-actions">
                <Icon
                  name={
                    item.type === "like" ? "heart" :
                    item.type === "comment" ? "comment" :
                    "user-plus"
                  }
                  size={22}
                />

                <strong>{item.message}</strong>
              </div>

              <p className="post-date">
                {formatPostDate(item.created_at)}
                {!item.is_read && " · Unread"}
              </p>

              <div className="engagement-actions">
                {!item.is_read && (
                  <button
                    className="post-action-button notification-read"
                    disabled={busy}
                    onClick={() => act(() =>
                      markNotificationRead(item.notification_id))}
                  >
                    Mark as read
                  </button>
                )}

                <button
                  className="post-action-button post-delete-button notification-delete"
                  disabled={busy}
                  onClick={() => act(() =>
                    deleteNotification(item.notification_id))}
                >
                  Delete
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
