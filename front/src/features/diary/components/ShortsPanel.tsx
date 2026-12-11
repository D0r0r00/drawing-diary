import { Clapperboard, Download, RotateCcw } from "lucide-react";
import { useEffect, useState } from "react";

import { formatDate } from "../utils/format";
import { analyzeDiaryMood } from "../utils/mood";
import { isShortsSupported, renderShorts } from "../utils/shorts";
import type { ShortsResult } from "../utils/shorts";
import type { DiaryDetail } from "../types/diary";

interface ShortsPanelProps {
  diary: DiaryDetail;
  author?: string;
}

function imageSource(diary: DiaryDetail) {
  if (diary.canvasData) {
    return diary.canvasData.startsWith("data:")
      ? diary.canvasData
      : `data:image/png;base64,${diary.canvasData}`;
  }
  return diary.imageUrl;
}

// 일기 상세 - "그림일기 쇼츠": 15초 세로 영상 만들기 + 다운로드
export default function ShortsPanel({ diary, author }: ShortsPanelProps) {
  const [progress, setProgress] = useState<number | null>(null);
  const [result, setResult] = useState<ShortsResult | null>(null);
  const [error, setError] = useState("");
  const [withMusic, setWithMusic] = useState(true);

  // 만든 영상 URL 정리
  useEffect(() => {
    return () => {
      if (result) URL.revokeObjectURL(result.url);
    };
  }, [result]);

  const src = imageSource(diary);
  if (!src || !isShortsSupported()) return null;

  const making = progress !== null;

  const handleMake = async () => {
    setError("");
    setResult(null);
    setProgress(0);

    try {
      // 배경 음악 분위기는 그림 무드(명도·채도)로 결정
      let music = null;
      if (withMusic) {
        try {
          const mood = await analyzeDiaryMood(diary);
          music = { brightness: mood.brightness, saturation: mood.saturation };
        } catch {
          music = { brightness: 70, saturation: 40 };
        }
      }

      const made = await renderShorts(
        {
          imageSrc: src,
          title: diary.title,
          content: diary.content,
          date: formatDate(diary.createdAt),
          author,
          music,
        },
        setProgress,
      );
      setResult(made);
    } catch (e) {
      console.error("쇼츠 생성 실패:", e);
      setError(e instanceof Error ? e.message : "영상을 만들지 못했어요.");
    } finally {
      setProgress(null);
    }
  };

  const fileName = `${(diary.title || "그림일기").replace(/[\\/:*?"<>|]/g, "").trim() || "그림일기"}-shorts.${result?.extension ?? "mp4"}`;

  return (
    <section className="dd-score shorts-panel">
      <div className="mood-panel-head">
        <div className="dd-section-label">그림일기 쇼츠</div>
        <small>15초 세로 영상</small>
      </div>

      {result ? (
        <div className="shorts-result">
          <video
            className="shorts-video"
            src={result.url}
            controls
            playsInline
            loop
            autoPlay
            muted
          />
          <div className="shorts-actions">
            <a
              className="dd-submit shorts-download"
              href={result.url}
              download={fileName}
            >
              <Download size={16} aria-hidden="true" />
              영상 저장하기
            </a>
            <button type="button" className="pd-button" onClick={handleMake}>
              <RotateCcw size={16} aria-hidden="true" />
              다시 만들기
            </button>
          </div>
        </div>
      ) : (
        <div className="shorts-empty">
          <p>그림과 일기 내용으로 SNS에 올리기 좋은 15초 영상을 만들어요.</p>

          <label className="shorts-option">
            <input
              type="checkbox"
              checked={withMusic}
              onChange={(e) => setWithMusic(e.target.checked)}
              disabled={making}
            />
            그림 분위기에 맞는 배경 음악 넣기
          </label>

          <button
            type="button"
            className="dd-submit shorts-make"
            onClick={handleMake}
            disabled={making}
          >
            <Clapperboard size={16} aria-hidden="true" />
            {making
              ? `만드는 중... ${Math.round((progress ?? 0) * 100)}%`
              : "쇼츠 만들기"}
          </button>

          {making && (
            <div className="mood-bar" aria-hidden="true">
              <span
                style={{
                  width: `${Math.round((progress ?? 0) * 100)}%`,
                  transition: "none",
                }}
              />
            </div>
          )}

          {making && (
            <small className="shorts-note">
              영상 길이만큼(약 15초) 걸려요. 이 화면을 켜 두세요.
            </small>
          )}
        </div>
      )}

      {error && <p className="dd-error">{error}</p>}
    </section>
  );
}
