import { Trash2 } from "lucide-react";
import { useEffect, useState } from "react";

import { ApiError } from "../../../api/client";
import { getRoom } from "../../../api/room";
import { forgetDraft, getDrafts } from "../utils/draftRooms";
import type { DraftRoom } from "../utils/draftRooms";

interface DraftListDialogProps {
  currentRoomId: number;
  onClose: () => void;
  onSelect: (roomId: number) => void;
}

function formatSavedAt(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";

  const hh = String(date.getHours()).padStart(2, "0");
  const mm = String(date.getMinutes()).padStart(2, "0");

  return `${date.getMonth() + 1}월 ${date.getDate()}일 ${hh}:${mm}`;
}

// 아직 발행 안 한(WAITING) 방만 남기고, 사라진 방(404)·권한 없는 방(403)·발행된 방은 정리
async function loadValidDrafts(): Promise<DraftRoom[]> {
  const drafts = getDrafts();

  const checked = await Promise.all(
    drafts.map(async (draft) => {
      try {
        const room = await getRoom(draft.roomId);

        if (room.status === "WAITING") return draft;

        forgetDraft(draft.roomId);
        return null;
      } catch (error) {
        if (
          error instanceof ApiError &&
          (error.status === 404 || error.status === 403)
        ) {
          forgetDraft(draft.roomId);
          return null;
        }

        // 네트워크 오류 등은 일단 목록에 남겨둠
        return draft;
      }
    }),
  );

  return checked.filter((draft): draft is DraftRoom => draft !== null);
}

export default function DraftListDialog({
  currentRoomId,
  onClose,
  onSelect,
}: DraftListDialogProps) {
  const [drafts, setDrafts] = useState<DraftRoom[] | null>(null);

  useEffect(() => {
    let cancelled = false;

    loadValidDrafts().then((list) => {
      if (!cancelled) setDrafts(list);
    });

    return () => {
      cancelled = true;
    };
  }, []);

  const handleRemove = (roomId: number) => {
    forgetDraft(roomId);
    setDrafts((prev) => prev?.filter((d) => d.roomId !== roomId) ?? null);
  };

  return (
    <div
      className="pd-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="임시저장 불러오기"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="pd-dialog">
        <header className="pd-header">
          <span>임시저장 불러오기</span>
        </header>

        <div className="pd-body">
          <p className="draft-hint">
            불러오면 지금 화면에서 저장하지 않은 내용은 사라져요.
          </p>

          {drafts === null ? (
            <div className="draft-state">불러오는 중...</div>
          ) : drafts.length === 0 ? (
            <div className="draft-state">임시저장한 그림일기가 없어요.</div>
          ) : (
            <ul className="draft-list">
              {drafts.map((draft) => {
                const isCurrent = draft.roomId === currentRoomId;

                return (
                  <li key={draft.roomId} className="draft-item">
                    <button
                      type="button"
                      className="draft-main"
                      disabled={isCurrent}
                      onClick={() => onSelect(draft.roomId)}
                    >
                      <strong>{draft.title.trim() || "제목 없음"}</strong>
                      <small>
                        {isCurrent
                          ? "지금 작업 중"
                          : formatSavedAt(draft.savedAt)}
                      </small>
                    </button>

                    {!isCurrent && (
                      <button
                        type="button"
                        className="icon-btn draft-remove"
                        aria-label="목록에서 지우기"
                        title="목록에서 지우기"
                        onClick={() => handleRemove(draft.roomId)}
                      >
                        <Trash2 size={16} aria-hidden="true" />
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <footer className="pd-footer">
          <button type="button" className="pd-button" onClick={onClose}>
            닫기
          </button>
        </footer>
      </div>
    </div>
  );
}
