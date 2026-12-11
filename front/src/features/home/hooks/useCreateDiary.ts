import { useState } from "react";
import { useNavigate } from "react-router-dom";

import { ApiError } from "../../../api/client";
import { createRoom, getRoom } from "../../../api/room";
import { forgetDraft, getDrafts } from "../../canvas/utils/draftRooms";

// 아직 발행 안 한(WAITING) 방 중 가장 최근 것 찾기. 끝났거나 사라진 방은 목록에서 정리
async function findResumableDraft() {
  for (const draft of getDrafts()) {
    try {
      const room = await getRoom(draft.roomId);

      if (room.status === "WAITING") return draft;

      forgetDraft(draft.roomId);
    } catch (error) {
      // 삭제됐거나(404) 더 이상 멤버가 아니면(403) 정리, 그 외 오류는 일단 건너뜀
      if (
        error instanceof ApiError &&
        (error.status === 404 || error.status === 403)
      ) {
        forgetDraft(draft.roomId);
      }
    }
  }

  return null;
}

// "그림일기 쓰기": 임시저장한 작업이 있으면 이어서 그릴지 묻고, 아니면 새 방 생성
export function useCreateDiary() {
  const navigate = useNavigate();
  const [creating, setCreating] = useState(false);

  const createDiary = async () => {
    if (creating) return;

    try {
      setCreating(true);

      const draft = await findResumableDraft();

      if (draft) {
        const name = draft.title.trim() || "제목 없음";
        const resume = window.confirm(
          `임시저장한 그림일기가 있어요. (${name})\n이어서 그릴까요?\n\n[취소]를 누르면 새로 시작해요.`,
        );

        if (resume) {
          navigate(`/canvas/${draft.roomId}`);
          return;
        }
      }

      const { roomId } = await createRoom();

      navigate(`/room/${roomId}`);
    } catch (error) {
      console.error("Room 생성 실패:", error);

      alert(
        error instanceof Error ? error.message : "그림일기를 만들 수 없습니다.",
      );
    } finally {
      setCreating(false);
    }
  };

  return { creating, createDiary };
}
