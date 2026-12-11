import { apiFetch } from "../../../api/client";

import type { AppNotification } from "../types/notification";

/* eslint-disable @typescript-eslint/no-explicit-any */
function normalize(raw: any): AppNotification {
  return {
    notificationId: raw.notificationId ?? raw.id,
    senderId: raw.senderId ?? null,
    senderNickname: raw.senderNickname ?? null,
    type: raw.type ?? "UNKNOWN",
    targetId: raw.targetId ?? null,
    isRead: Boolean(raw.isRead ?? raw.read),
    createdAt: raw.createdAt ?? "",
  };
}
/* eslint-enable @typescript-eslint/no-explicit-any */

// 최신순
export async function getNotifications(): Promise<AppNotification[]> {
  const data = await apiFetch("/api/notifications");

  return Array.isArray(data) ? data.map(normalize) : [];
}

export async function markNotificationRead(
  notificationId: number,
): Promise<void> {
  await apiFetch(`/api/notifications/${notificationId}/read`, {
    method: "PATCH",
  });
}

export async function markAllNotificationsRead(): Promise<number> {
  const data = await apiFetch("/api/notifications/read-all", {
    method: "PATCH",
  });

  return data?.updatedCount ?? 0;
}
