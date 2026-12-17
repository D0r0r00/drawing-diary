import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

import MoodSummary from "./MoodSummary";
import { analyzeDiaryMood } from "../utils/mood";
import type { MoodResult } from "../utils/mood";
import type { DiaryDetail } from "../types/diary";

interface MoodPanelProps {
  diary: DiaryDetail;
  showTrackerLink?: boolean;
}

// 일기 상세 - AI 평가 아래 "그림 무드"
export default function MoodPanel({
  diary,
  showTrackerLink = false,
}: MoodPanelProps) {
  const navigate = useNavigate();
  const [mood, setMood] = useState<MoodResult | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;

    analyzeDiaryMood(diary)
      .then((result) => {
        if (!cancelled) setMood(result);
      })
      .catch((error) => {
        console.error("그림 무드 분석 실패:", error);
        if (!cancelled) setFailed(true);
      });

    return () => {
      cancelled = true;
    };
  }, [diary]);

  // 그림이 없거나 분석할 수 없으면 섹션 자체를 숨김
  if (failed || (!diary.canvasData && !diary.imageUrl)) return null;

  return (
    <section className="dd-score mood-panel">
      <div className="mood-panel-head">
        <div className="dd-section-label">그림 무드</div>
        <small>
          {mood?.source === "server"
            ? "AI 서버 색채 분석"
            : mood?.source === "browser"
              ? "AI 서버 응답이 없어 브라우저에서 계산했어요"
              : "AI 서버가 그림의 색을 분석하는 중 (처음엔 최대 1분)"}
        </small>
      </div>

      {mood ? (
        <MoodSummary mood={mood} />
      ) : (
        <div className="skeleton" style={{ height: 120, borderRadius: 12 }} />
      )}

      {showTrackerLink && (
        <button
          type="button"
          className="pd-button mood-tracker-link"
          onClick={() => navigate("/mood")}
        >
          내 무드 트래커 보기
        </button>
      )}
    </section>
  );
}
