import { Lightbulb, RefreshCw } from "lucide-react";
import { useState } from "react";

import { analyzeColorShares, suggestPrompts } from "../utils/diaryPrompts";
import type { PromptSet } from "../utils/diaryPrompts";

interface DiaryPromptCardProps {
  // 지금 캔버스 그림(data URL). 못 만들면 null
  getImage: () => string | null;
  // 질문을 누르면 일기 칸에 첫 문장을 이어 붙임
  onInsert: (starter: string) => void;
  disabled?: boolean;
}

// 캔버스 오른쪽 "일기 쓸 거리": 그림 색을 보고 질문 3개 제안
export default function DiaryPromptCard({
  getImage,
  onInsert,
  disabled = false,
}: DiaryPromptCardProps) {
  const [seed, setSeed] = useState(() => Math.floor(Math.random() * 1000));
  const [set, setSet] = useState<PromptSet>(() => suggestPrompts(null, seed));
  const [analyzing, setAnalyzing] = useState(false);

  // 지금 그림을 다시 보고 질문 고르기
  const refresh = async () => {
    const nextSeed = seed + 1;
    setSeed(nextSeed);
    setAnalyzing(true);

    try {
      const src = getImage();
      const colors = src ? await analyzeColorShares(src) : null;
      setSet(suggestPrompts(colors, nextSeed));
    } catch (error) {
      console.error("그림 색 분석 실패:", error);
      setSet(suggestPrompts(null, nextSeed));
    } finally {
      setAnalyzing(false);
    }
  };

  return (
    <section className="diary-prompt" aria-label="일기 쓸 거리">
      <header className="diary-prompt-head">
        <span>
          <Lightbulb size={15} aria-hidden="true" />
          일기 쓸 거리
        </span>
        <button
          type="button"
          className="diary-prompt-refresh"
          onClick={refresh}
          disabled={analyzing || disabled}
        >
          <RefreshCw
            size={13}
            aria-hidden="true"
            className={analyzing ? "spin" : ""}
          />
          {analyzing ? "그림 보는 중" : "그림 보고 추천"}
        </button>
      </header>

      {set.reason && <p className="diary-prompt-reason">🎨 {set.reason}</p>}

      <ul className="diary-prompt-list">
        {set.prompts.map((p) => (
          <li key={p.question}>
            <button
              type="button"
              onClick={() => onInsert(p.starter)}
              disabled={disabled}
              title="누르면 일기 칸에 첫 문장이 들어가요"
            >
              {p.question}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
