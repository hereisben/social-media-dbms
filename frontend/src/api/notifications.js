import { apiRequest } from "./client.js";

export function getNotifications(
  { limit = 20, signal } = {},
) {
  const params = new URLSearchParams({
    limit: String(limit),
  });

  return apiRequest(`/notifications?${params}`, {
    signal,
  });
}

export function getUnreadCount({ signal } = {}) {
  return apiRequest("/notifications/unread-count", {
    signal,
  });
}

export function markAllNotificationsRead() {
  return apiRequest("/notifications/read-all", {
    method: "PATCH",
  });
}

export function markNotificationRead(notificationId) {
  return apiRequest(`/notifications/${notificationId}/read`, {
    method: "PATCH",
  });
}

export function clearReadNotifications() {
  return apiRequest("/notifications/read", {
    method: "DELETE",
  });
}

export function deleteNotification(notificationId) {
  return apiRequest(`/notifications/${notificationId}`, {
    method: "DELETE",
  });
}
