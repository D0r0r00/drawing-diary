import { FolderOpen, ArrowLeft, Sparkles } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";

import type Konva from "konva";

import { CanvasStage, Toolbar, Sidebar, DiaryEditor } from "../features/canvas";
import PublishDialog from "../features/canvas/components/PublishDialog";
import GuideDialog from "../features/canvas/components/GuideDialog";
import { GUIDE_LAYER_NAME } from "../features/canvas/components/CanvasStage";

import { getRoomCanvas, saveRoomCanvas, submitRoom } from "../api/room";
import {
  forgetDraft,
  rememberDraft,
} from "../features/canvas/utils/draftRooms";
import DraftListDialog from "../features/canvas/components/DraftListDialog";
import DiaryPromptCard from "../features/canvas/components/DiaryPromptCard";
import RealtimeBadge from "../features/canvas/components/RealtimeBadge";
import useRealtime from "../features/canvas/hooks/useRealtime";
import { uploadImage } from "../api/image";

import { useCanvasStore } from "../features/canvas/store/canvasStore";
import { useGuideStore } from "../features/canvas/store/guideStore";

import type { PublishOptions } from "../features/canvas/components/PublishDialog";

import "../features/canvas/styles/canvas.css";
import "../features/canvas/styles/dialogs.css";

function formatTime(date: Date) {
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");

  return `${hours}:${minutes}`;
}

export default function CanvasPage() {
  const { roomId } = useParams<{ roomId: string }>();
  const navigate = useNavigate();

  const stageRef = useRef<Konva.Stage | null>(null);

  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");

  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [lastSavedAt, setLastSavedAt] = useState<Date | null>(null);

  const [showPublish, setShowPublish] = useState(false);
  const [publishError, setPublishError] = useState("");

  const [showGuide, setShowGuide] = useState(false);
  const [showDrafts, setShowDrafts] = useState(false);

  // Zustand Canvas Store
  const setCanvasImageData = useCanvasStore(
    (state) => state.setCanvasImageData,
  );

  const resetCanvas = useCanvasStore((state) => state.resetCanvas);

  // ========================================
  // Room ID 확인
  // ========================================

  const numericRoomId = Number(roomId);

  // 실시간 협업 연결 (기존 그림을 다 불러온 뒤 시작)
  const { status: realtimeStatus } = useRealtime(
    numericRoomId,
    stageRef,
    !isLoading,
  );

  // ========================================
  // 페이지를 떠날 때 AI 가이드 정리
  // ========================================

  useEffect(() => {
    return () => {
      useGuideStore.getState().clearGuide();
    };
  }, []);

  // ========================================
  // 기존 작업 내용 불러오기
  // ========================================

  useEffect(() => {
    if (!roomId || Number.isNaN(numericRoomId)) {
      alert("잘못된 Room입니다.");
      navigate("/");
      return;
    }

    let cancelled = false;

    const loadRoomCanvas = async () => {
      try {
        setIsLoading(true);

        // 이전 Room의 Canvas 데이터 초기화
        resetCanvas();

        setTitle("");
        setContent("");

        const data = await getRoomCanvas(numericRoomId);

        // Room 이동 등으로 요청이 취소된 경우 처리하지 않음
        if (cancelled) return;

        // 기존 제목/내용 복원 (null, undefined 모두 빈 값으로)
        setTitle(data?.title ?? "");
        setContent(data?.content ?? "");

        // 기존 Canvas 이미지 복원
        setCanvasImageData(data?.canvasData || null);

        // 저장된 작업이 있는 방이면 "이어서 그리기" 목록에 기록
        if (data?.canvasData || data?.title || data?.content) {
          rememberDraft(numericRoomId, data?.title ?? "");
        }
      } catch (error) {
        if (cancelled) return;

        console.error("Canvas 불러오기 실패:", error);

        alert("그림일기 작업 공간을 불러오지 못했습니다.");
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    };

    loadRoomCanvas();

    return () => {
      cancelled = true;
    };
  }, [roomId, numericRoomId, navigate, resetCanvas, setCanvasImageData]);

  // ========================================
  // 현재 Canvas 데이터 생성
  // ========================================

  const getCanvasData = () => {
    const stage = stageRef.current;

    if (!stage) {
      throw new Error("Canvas를 찾을 수 없습니다.");
    }

    // AI 가이드는 밑그림일 뿐이므로 내보내기 동안만 숨김
    const guideLayer = stage.findOne(`.${GUIDE_LAYER_NAME}`);
    const guideWasVisible = guideLayer?.isVisible() ?? false;

    if (guideLayer && guideWasVisible) {
      guideLayer.hide();
    }

    let dataUrl: string;

    try {
      dataUrl = stage.toDataURL({
        pixelRatio: 1,
      });
    } finally {
      if (guideLayer && guideWasVisible) {
        guideLayer.show();
      }
    }

    if (!dataUrl) {
      throw new Error("Canvas 데이터를 생성하지 못했습니다.");
    }

    // data:image/png;base64, 부분 제거
    const base64 = dataUrl.includes(",") ? dataUrl.split(",")[1] : dataUrl;

    if (!base64) {
      throw new Error("Base64 Canvas 데이터를 생성하지 못했습니다.");
    }

    return base64;
  };

  // ========================================
  // 입력 검증
  // ========================================

  const validate = () => {
    if (!title.trim()) {
      alert("제목을 입력해주세요.");
      return false;
    }

    if (!content.trim()) {
      alert("내용을 입력해주세요.");
      return false;
    }

    if (!roomId || Number.isNaN(numericRoomId)) {
      alert("잘못된 Room입니다.");
      return false;
    }

    return true;
  };

  // ========================================
  // 임시 저장
  // ========================================

  const handleSave = async () => {
    if (!validate()) return;

    try {
      setIsSaving(true);

      const canvasData = getCanvasData();

      await saveRoomCanvas(numericRoomId, {
        canvasData,
        title: title.trim(),
        content: content.trim(),
      });

      setLastSavedAt(new Date());

      // 나갔다가 "그림일기 쓰기"로 다시 들어와도 이 방을 이어서 열 수 있게 기록
      rememberDraft(numericRoomId, title.trim());
    } catch (error) {
      console.error("일기 임시 저장 실패:", error);

      alert("일기 저장에 실패했습니다.");
    } finally {
      setIsSaving(false);
    }
  };

  // ========================================
  // 발행 (1) 발행 설정 모달 열기
  // ========================================

  const handleOpenPublish = () => {
    if (!validate()) return;

    setPublishError("");
    setShowPublish(true);
  };

  // ========================================
  // 발행 (2) 실제 발행
  // ========================================

  const handlePublish = async (options: PublishOptions) => {
    try {
      setIsSubmitting(true);
      setPublishError("");

      // 1. Canvas → Base64
      const canvasData = getCanvasData();

      // 2. 이미지 서버 업로드
      const { url: imageUrl } = await uploadImage(canvasData);

      // 3. Room Submit
      const result = await submitRoom(numericRoomId, {
        canvasData,
        title: title.trim(),
        content: content.trim(),

        // Base64가 아니라 서버에서 받은 URL
        finalImg: imageUrl,

        visibility: options.visibility,
        categoryId: options.categoryId,
        tags: options.tags,
      });

      // 발행된 방은 더 이상 이어 그릴 대상이 아님
      forgetDraft(numericRoomId);

      // 4. 완료 → 발행된 일기 상세로 이동 (거기서 AI 채점도 받을 수 있음)
      const diaryId = result?.diaryId;

      navigate(diaryId ? `/diary/${diaryId}` : "/", { replace: true });
    } catch (error) {
      console.error("그림일기 발행 실패:", error);

      setPublishError(
        error instanceof Error
          ? error.message
          : "그림일기 발행에 실패했습니다.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  // ========================================
  // Loading
  // ========================================

  if (isLoading) {
    return (
      <main className="canvas-page">
        <div className="canvas-shell">
          <div className="canvas-loading">그림일기를 불러오는 중...</div>
        </div>
      </main>
    );
  }

  // ========================================
  // Render
  // ========================================

  const isBusy = isSaving || isSubmitting;
  const isEmpty = !title.trim() || !content.trim();

  return (
    <main className="canvas-page">
      <div className="canvas-shell">
        {/* Header */}
        <header className="canvas-header">
          <div className="canvas-title">
            <button
              type="button"
              className="icon-btn"
              onClick={() => navigate(-1)}
              aria-label="나가기"
            >
              <ArrowLeft size={22} aria-hidden="true" />
            </button>

            <div className="canvas-title-text">
              <span>그림일기 작성</span>

              <small className="canvas-save-status">
                {lastSavedAt
                  ? `${formatTime(lastSavedAt)}에 임시 저장됨`
                  : "아직 저장하지 않았어요"}
                <RealtimeBadge status={realtimeStatus} />
              </small>
            </div>
          </div>

          <div className="canvas-header-actions">
            <button
              type="button"
              className="canvas-header-save-button"
              onClick={() => setShowGuide(true)}
              disabled={isBusy}
            >
              <Sparkles size={16} aria-hidden="true" />
              <span>AI 가이드</span>
            </button>

            <button
              type="button"
              className="canvas-header-save-button"
              onClick={handleSave}
              disabled={isBusy || isEmpty}
            >
              {isSaving ? "저장 중..." : "임시 저장"}
            </button>

            <button
              type="button"
              className="canvas-header-save-button canvas-load-button"
              onClick={() => setShowDrafts(true)}
              disabled={isBusy}
              aria-label="임시저장 불러오기"
            >
              <FolderOpen size={16} aria-hidden="true" />
              <span>불러오기</span>
            </button>

            <button
              type="button"
              className="canvas-header-submit-button"
              onClick={handleOpenPublish}
              disabled={isBusy || isEmpty}
            >
              {isSubmitting ? "발행 중..." : "발행"}
            </button>
          </div>
        </header>

        {/* Body */}
        <div className="canvas-body">
          {/* 색상 · 레이어 */}
          <aside className="canvas-sidebar">
            <Sidebar />
          </aside>

          {/* 그림 + 일기 */}
          <section className="canvas-workspace">
            <div className="canvas-diary-book">
              <section className="canvas-diary-page canvas-diary-page-left">
                <div className="canvas-drawing-area">
                  <CanvasStage ref={stageRef} />
                </div>
              </section>

              <section className="canvas-diary-page canvas-diary-page-right">
                <DiaryEditor
                  title={title}
                  content={content}
                  onTitleChange={setTitle}
                  onContentChange={setContent}
                  onSave={handleSave}
                  onSubmit={handleOpenPublish}
                  isSaving={isSaving}
                  isSubmitting={isSubmitting}
                />

                <DiaryPromptCard
                  getImage={() => {
                    try {
                      return `data:image/png;base64,${getCanvasData()}`;
                    } catch {
                      return null;
                    }
                  }}
                  onInsert={(starter) =>
                    setContent((prev) =>
                      prev.trim()
                        ? `${prev.replace(/\s+$/, "")}\n${starter}`
                        : starter,
                    )
                  }
                  disabled={isSaving || isSubmitting}
                />
              </section>
            </div>
          </section>

          {/* 도구 */}
          <aside className="canvas-toolbar">
            <Toolbar />
          </aside>
        </div>
      </div>

      {showDrafts && (
        <DraftListDialog
          currentRoomId={numericRoomId}
          onClose={() => setShowDrafts(false)}
          onSelect={(id) => {
            setShowDrafts(false);
            setLastSavedAt(null);
            navigate(`/canvas/${id}`);
          }}
        />
      )}

      {showPublish && (
        <PublishDialog
          submitting={isSubmitting}
          error={publishError}
          onCancel={() => setShowPublish(false)}
          onConfirm={handlePublish}
        />
      )}

      {showGuide && (
        <GuideDialog
          roomId={numericRoomId}
          initialText={content}
          onClose={() => setShowGuide(false)}
        />
      )}
    </main>
  );
}
