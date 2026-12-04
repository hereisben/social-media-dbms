import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { getUnreadCount } from "../../api/notifications.js";

import "../../styles/social.css";

export default function NotificationCount() {
  const [count, setCount] = useState(0);
  const location = useLocation();

  useEffect(() => {
    const controller = new AbortController();

    async function refresh() {
      try {
        const data = await getUnreadCount({
          signal: controller.signal,
        });

        if (!controller.signal.aborted) {
          setCount(data.unread);
        }
      } catch {
        // Notification count must not block navigation.
      }
    }

    void refresh();

    window.addEventListener("notifications-changed", refresh);

    const timer = setInterval(refresh, 30000);

    return () => {
      controller.abort();
      clearInterval(timer);
      window.removeEventListener("notifications-changed", refresh);
    };
  }, [location.pathname]);

  if (count <= 0) return null;

  return (
    <span
      className="notification-count"
      aria-label={`${count} unread notifications`}
    >
      {count > 99 ? "99+" : count}
    </span>
  );
}
