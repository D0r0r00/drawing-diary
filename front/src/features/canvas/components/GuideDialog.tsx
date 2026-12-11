import { useState } from "react";

import { generateGuides } from "../../../api/ai";
import { useGuideStore } from "../store/guideStore";

import type { GuideItem } from "../../../api/ai";

interface GuideDialogProps {
  roomId: number;
  initialText: string;
  onClose: () => void;
}

export default function GuideDialog({
  roomId,
  initialText,
  onClose,
}: GuideDialogProps) {
  const [text, setText] = useState(initialText);
  const [guides, setGuides] = useState<GuideItem[]>([]);

  const [loading, setLoading] = useState(false);
  const [applying, setApplying] = useState<string | null>(null);
  const [error, setError] = useState("");

  const guideImage = useGuideStore((state) => state.imageUrl);
  const opacity = useGuideStore((state) => state.opacity);
  const visible = useGuideStore((state) => state.visible);

  const setGuide = useGuideStore((state) => state.setGuide);
  const clearGuide = useGuideStore((state) => state.clearGuide);
  const setOpacity = useGuideStore((state) => state.setOpacity);
  const setVisible = useGuideStore((state) => state.setVisible);

  const busy = loading || applying !== null;

  const handleGenerate = async () => {
    const value = text.trim();

    if (!value) {
      setError("오늘 있었던 일을 입력해주세요.");
      return;
    }

    setError("");
    setGuides([]);

    try {
      setLoading(true);

      const list = await generateGuides(roomId, value);

      setGuides(list);

      if (list.length === 0 || list.every((item) => !item.imageUrl)) {
        setError("가이드를 만들지 못했어요. 잠시 후 다시 시도해주세요.");
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "가이드 생성에 실패했어요.");
    } finally {
      setLoading(false);
    }
  };

  // 선택한 가이드를 blob으로 받아 밑그림으로 사용
  // (다른 도메인 이미지를 캔버스에 그대로 그리면 toDataURL이 막히기 때문)
  const handleApply = async (item: GuideItem) => {
    if (!item.imageUrl || applying) return;

    setError("");

    try {
      setApplying(item.style);

      const response = await fetch(item.imageUrl);

      if (!response.ok) {
        throw new Error("이미지 요청 실패");
      }

      const blob = await response.blob();

      setGuide(URL.createObjectURL(blob));
    } catch (e) {
      console.error("가이드 적용 실패:", e);

      setError("가이드 이미지를 불러오지 못했어요.");
    } finally {
      setApplying(null);
    }
  };

  return (
    <div
      className="pd-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="AI 선화 가이드"
    >
      <div className="pd-dialog pd-dialog-wide">
        <header className="pd-header">
          <span>AI 선화 가이드</span>
        </header>

        <div className="pd-body">
          <div className="pd-label">오늘 있었던 일</div>

          <textarea
            className="pd-textarea"
            placeholder="예) 오늘 공원 벤치에서 커피 마시며 노을을 봤다"
            value={text}
            onChange={(e) => setText(e.target.value)}
            disabled={busy}
          />

          <button
            type="button"
            className="pd-button primary"
            onClick={handleGenerate}
            disabled={busy || !text.trim()}
          >
            {loading ? "가이드 만드는 중..." : "가이드 3종 만들기"}
          </button>

          {loading && (
            <p className="pd-hint">
              AI 서버가 잠들어 있으면 처음엔 최대 1분 정도 걸려요.
            </p>
          )}

          {guides.length > 0 && (
            <>
              <div className="pd-label">마음에 드는 밑그림 선택</div>

              <div className="pd-guide-grid">
                {guides.map((item) => (
                  <button
                    key={item.style}
                    type="button"
                    className="pd-guide-card"
                    onClick={() => handleApply(item)}
                    disabled={!item.imageUrl || busy}
                  >
                    {item.imageUrl ? (
                      <img src={item.imageUrl} alt={item.styleName} />
                    ) : (
                      <span className="pd-guide-fail">
                        {item.error ?? "생성 실패"}
                      </span>
                    )}

                    <small>
                      {applying === item.style ? "적용 중..." : item.styleName}
                    </small>
                  </button>
                ))}
              </div>
            </>
          )}

          {guideImage && (
            <>
              <div className="pd-label">현재 밑그림</div>

              <div className="pd-guide-controls">
                <label>
                  <input
                    type="checkbox"
                    checked={visible}
                    onChange={(e) => setVisible(e.target.checked)}
                  />
                  보이기
                </label>

                <label>
                  투명도 {opacity}%
                  <input
                    type="range"
                    min={10}
                    max={100}
                    step={5}
                    value={opacity}
                    onChange={(e) => setOpacity(Number(e.target.value))}
                  />
                </label>

                <button type="button" className="pd-link" onClick={clearGuide}>
                  가이드 제거
                </button>
              </div>

              <p className="pd-hint">
                가이드는 그리는 동안만 보이고, 발행되는 그림에는 포함되지
                않아요.
              </p>
            </>
          )}

          {error && <p className="pd-error">{error}</p>}
        </div>

        <footer className="pd-footer">
          <button
            type="button"
            className="pd-button"
            onClick={onClose}
            disabled={loading}
          >
            닫기
          </button>
        </footer>
      </div>
    </div>
  );
}
