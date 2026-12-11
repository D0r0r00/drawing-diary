import { useEffect, useState } from "react";

import { getAiScore, requestAiScore } from "../../../api/ai";

import type { AiScore } from "../../../api/ai";

interface AiScorePanelProps {
  diaryId: number;
  // 일기 협업자만 채점 요청 가능
  canScore: boolean;
}

export default function AiScorePanel({ diaryId, canScore }: AiScorePanelProps) {
  const [score, setScore] = useState<AiScore | null>(null);
  const [loading, setLoading] = useState(true);
  const [scoring, setScoring] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

    getAiScore(diaryId)
      .then((data) => {
        if (!cancelled) setScore(data);
      })
      .catch((e) => {
        // 점수는 부가 정보라 조회 실패해도 페이지를 막지 않음
        console.error("AI 점수 조회 실패:", e);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [diaryId]);

  const handleScore = async () => {
    if (scoring) return;

    setError("");

    try {
      setScoring(true);

      setScore(await requestAiScore(diaryId));
    } catch (e) {
      setError(e instanceof Error ? e.message : "채점에 실패했어요.");
    } finally {
      setScoring(false);
    }
  };

  if (loading) return null;

  // 점수가 없고 채점 권한도 없으면 아무것도 보여주지 않음
  if (!score && !canScore) return null;

  return (
    <section className="dd-score">
      <div className="dd-section-label">AI 평가</div>

      {score ? (
        <>
          <div className="dd-score-grid">
            <div>
              <small>일치도</small>
              <strong>{score.relevanceScore}</strong>
            </div>

            <div>
              <small>색감</small>
              <strong>{score.colorScore}</strong>
            </div>

            <div>
              <small>좋아요</small>
              <strong>{score.likeScore}</strong>
            </div>

            <div className="dd-score-total">
              <small>총점</small>
              <strong>{score.totalScore}</strong>
            </div>
          </div>

          {score.feedback && (
            <p className="dd-score-feedback">{score.feedback}</p>
          )}
        </>
      ) : (
        <div className="dd-empty">아직 AI 점수가 없어요.</div>
      )}

      {canScore && (
        <div className="dd-score-actions">
          <button
            type="button"
            className="dd-submit"
            onClick={handleScore}
            disabled={scoring}
          >
            {scoring
              ? "AI가 그림을 보는 중..."
              : score
                ? "다시 채점받기"
                : "AI 채점 받기"}
          </button>

          {scoring && (
            <small>AI 서버가 잠들어 있으면 최대 1분 정도 걸려요.</small>
          )}
        </div>
      )}

      {error && <p className="dd-error">{error}</p>}
    </section>
  );
}
