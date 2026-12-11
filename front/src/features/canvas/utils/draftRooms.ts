import { useAuthStore } from "../../auth/store/authStore";

// 백엔드에 "내가 작업 중인 방 목록" API가 없어서,
// 임시저장한 방 id를 브라우저(localStorage)에 사용자별로 기억해 둔다.
// → "그림일기 쓰기"를 눌렀을 때 이어서 그릴 수 있게 하는 용도

export interface DraftRoom {
  roomId: number;
  title: string;
  savedAt: string; // ISO
}

const MAX_DRAFTS = 10;

function storageKey() {
  const userId = useAuthStore.getState().userId;
  return `drawing-diary:drafts:${userId ?? "guest"}`;
}

export function getDrafts(): DraftRoom[] {
  try {
    const raw = localStorage.getItem(storageKey());
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

function writeDrafts(list: DraftRoom[]) {
  try {
    localStorage.setItem(
      storageKey(),
      JSON.stringify(list.slice(0, MAX_DRAFTS)),
    );
  } catch {
    // 저장소를 못 쓰는 환경(시크릿 모드 등)이면 조용히 무시
  }
}

// 최근 저장한 방이 맨 앞으로 오도록 기록
export function rememberDraft(roomId: number, title = "") {
  const rest = getDrafts().filter((d) => d.roomId !== roomId);
  writeDrafts([{ roomId, title, savedAt: new Date().toISOString() }, ...rest]);
}

export function forgetDraft(roomId: number) {
  writeDrafts(getDrafts().filter((d) => d.roomId !== roomId));
}

// 저장 데이터가 base64를 한 번 더 감싼 형태로 와도 이미지로 쓸 수 있게 정리
export function toImageSrc(canvasData: string): string {
  if (canvasData.startsWith("data:image")) return canvasData;

  // PNG base64는 "iVBOR"로 시작. 아니면 이중 인코딩인지 한 번 풀어 본다.
  if (!canvasData.startsWith("iVBOR")) {
    try {
      const decoded = atob(canvasData);
      if (decoded.startsWith("data:image")) return decoded;
      if (decoded.startsWith("iVBOR"))
        return `data:image/png;base64,${decoded}`;
    } catch {
      // base64가 아니면 원래 값 그대로 시도
    }
  }

  return `data:image/png;base64,${canvasData}`;
}
