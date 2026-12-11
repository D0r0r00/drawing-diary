import { apiFetch } from "./client";

export interface CreateRoomResponse {
  roomId: number;
}

export interface RoomMember {
  userId: number;
  nickname: string;
  profileImageUrl: string | null;
}

export interface RoomInfo {
  roomId: number;
  status: "WAITING" | "FINISHED";
  ownerId: number;
  members: RoomMember[];
}

export interface RoomCanvasResponse {
  roomId?: number;
  canvasData: string | null;
  title: string | null;
  content: string | null;
}

// ========================================
// Room 생성
// ========================================

export async function createRoom(): Promise<CreateRoomResponse> {
  return apiFetch("/api/rooms", {
    method: "POST",
  });
}

// ========================================
// Room 정보 조회
// ========================================

export async function getRoom(roomId: number): Promise<RoomInfo> {
  return apiFetch(`/api/rooms/${roomId}`);
}

// ========================================
// 친구 초대
// ========================================

export async function inviteUsers(
  roomId: number,
  invitedUserIds: number[],
): Promise<void> {
  return apiFetch(`/api/rooms/${roomId}/invite`, {
    method: "POST",
    body: JSON.stringify({
      invitedUserIds,
    }),
  });
}

// ========================================
// 초대받은 Room 참여
// ========================================

export async function joinRoom(roomId: number): Promise<void> {
  return apiFetch(`/api/rooms/${roomId}/join`, {
    method: "POST",
  });
}

// ========================================
// Room 나가기
// ========================================

export async function leaveRoom(roomId: number): Promise<void> {
  return apiFetch(`/api/rooms/${roomId}/leave`, {
    method: "DELETE",
  });
}

// ========================================
// Room 삭제 (방장 전용)
// ========================================

export async function deleteRoom(roomId: number): Promise<void> {
  return apiFetch(`/api/rooms/${roomId}`, {
    method: "DELETE",
  });
}

// ========================================
// 작업 중인 Canvas 조회
// ========================================

export async function getRoomCanvas(
  roomId: number,
): Promise<RoomCanvasResponse> {
  return apiFetch(`/api/rooms/${roomId}/canvas`);
}

// ========================================
// 작업 중인 Canvas 저장
// ========================================

export async function saveRoomCanvas(
  roomId: number,
  data: {
    canvasData?: string;
    title?: string;
    content?: string;
  },
) {
  return apiFetch(`/api/rooms/${roomId}/canvas`, {
    method: "PUT",
    body: JSON.stringify(data),
  });
}

// ========================================
// Diary 발행
// ========================================

export async function submitRoom(
  roomId: number,
  data: {
    canvasData: string;
    title: string;
    content: string;
    finalImg: string;
    visibility: "PUBLIC" | "PRIVATE" | "FOLLOWERS_ONLY";
    categoryId: number | null;
    tags?: string[];
  },
) {
  return apiFetch(`/api/rooms/${roomId}/submit`, {
    method: "POST",
    body: JSON.stringify(data),
  });
}
