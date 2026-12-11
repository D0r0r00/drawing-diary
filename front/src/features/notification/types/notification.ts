export type NotificationType = "ROOM_INVITE" | "FOLLOW" | "COMMENT" | "LIKE";

export interface AppNotification {
  notificationId: number;
  senderId: number | null;
  // 발신자가 탈퇴하면 null
  senderNickname: string | null;
  // 알 수 없는 타입이 와도 깨지지 않게 string 허용
  type: NotificationType | string;
  // ROOM_INVITE = roomId, COMMENT/LIKE = diaryId, FOLLOW = null
  targetId: number | null;
  isRead: boolean;
  createdAt: string;
}
