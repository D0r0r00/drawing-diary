import { ArrowLeft, ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import MoodMonthChart from "../features/diary/components/MoodMonthChart";
import type { MoodPoint } from "../features/diary/components/MoodMonthChart";
import MoodSummary from "../features/diary/components/MoodSummary";
import { getDiary } from "../features/diary/services/diaryDetailService";
import { formatDate } from "../features/diary/utils/format";
import { analyzeDiaryMood } from "../features/diary/utils/mood";
import type { MoodResult } from "../features/diary/utils/mood";
import { getMyDiaries } from "../features/profile/services/profileService";
import type { Diary } from "../features/profile/types/profile";

import "../features/diary/styles/diary-detail.css";

// 직전 일기 대비 이만큼 이상 바뀌면 "색이 크게 달라진 날"
const BIG_CHANGE = 10;

type MoodState = MoodResult | "loading" | "error";

interface YearMonth {
  year: number;
  month: number; // 1~12
}

function toDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function ymKey({ year, month }: YearMonth) {
  return year * 100 + month;
}

// 목록 썸네일 URL로 먼저 분석하고, 안 되면(CORS 등) 상세의 원본 그림으로 다시 시도
async function analyzeListDiary(diary: Diary): Promise<MoodResult> {
  try {
    return await analyzeDiaryMood({
      id: diary.id,
      imageUrl: diary.thumbnailUrl ?? diary.imageUrl,
    });
  } catch {
    const detail = await getDiary(diary.id);
    return analyzeDiaryMood(detail);
  }
}

export default function MoodTrackerPage() {
  const navigate = useNavigate();

  const [diaries, setDiaries] = useState<Diary[] | null>(null);
  const [loadError, setLoadError] = useState("");
  const [moods, setMoods] = useState<Record<number, MoodState>>({});
  const [current, setCurrent] = useState<YearMonth | null>(null);

  // 1) 내 일기 전체 불러오기 → 가장 최근 일기가 있는 달부터 보여주기
  useEffect(() => {
    let cancelled = false;

    getMyDiaries()
      .then((list) => {
        if (cancelled) return;

        const dated = list
          .filter((d) => toDate(d.createdAt))
          .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));

        setDiaries(dated);

        const latest = dated[0] ? toDate(dated[0].createdAt) : new Date();
        const base = latest ?? new Date();
        setCurrent({ year: base.getFullYear(), month: base.getMonth() + 1 });
      })
      .catch((error) => {
        if (!cancelled) {
          setLoadError(
            error instanceof Error
              ? error.message
              : "일기를 불러오지 못했어요.",
          );
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  // 일기가 있는 달 목록 (이전/다음 달 이동 범위)
  const months = useMemo(() => {
    const keys = new Set<number>();
    diaries?.forEach((d) => {
      const date = toDate(d.createdAt);
      if (date) keys.add(date.getFullYear() * 100 + date.getMonth() + 1);
    });
    return [...keys].sort((a, b) => a - b);
  }, [diaries]);

  // 선택한 달의 일기 (오래된 순)
  const monthDiaries = useMemo(() => {
    if (!diaries || !current) return [];
    return diaries
      .filter((d) => {
        const date = toDate(d.createdAt);
        return (
          date &&
          date.getFullYear() === current.year &&
          date.getMonth() + 1 === current.month
        );
      })
      .sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1));
  }, [diaries, current]);

  // 2) 선택한 달의 일기만 분석 (한 번 분석한 건 캐시)
  useEffect(() => {
    let cancelled = false;

    monthDiaries.forEach((diary) => {
      if (moods[diary.id] && moods[diary.id] !== "error") return;

      setMoods((prev) => ({ ...prev, [diary.id]: "loading" }));
      analyzeListDiary(diary)
        .then((mood) => {
          if (!cancelled) setMoods((prev) => ({ ...prev, [diary.id]: mood }));
        })
        .catch(() => {
          if (!cancelled)
            setMoods((prev) => ({ ...prev, [diary.id]: "error" }));
        });
    });

    return () => {
      cancelled = true;
    };
    // moods는 진행 상황 표시용이라 의존성에서 제외 (무한 반복 방지)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [monthDiaries]);

  // 분석 끝난 일기들
  const analyzed = monthDiaries
    .map((diary) => ({ diary, mood: moods[diary.id] }))
    .filter(
      (item): item is { diary: Diary; mood: MoodResult } =>
        typeof item.mood === "object",
    );

  const average = analyzed.length
    ? Math.round(
        analyzed.reduce((sum, item) => sum + item.mood.score, 0) /
          analyzed.length,
      )
    : null;

  // 그래프 점 + 크게 달라진 날 표시
  const points: MoodPoint[] = analyzed.map((item, i) => {
    const prev = analyzed[i - 1];
    return {
      diaryId: item.diary.id,
      day: toDate(item.diary.createdAt)?.getDate() ?? 1,
      score: item.mood.score,
      title: item.diary.title || "제목 없음",
      big: Boolean(
        prev && Math.abs(item.mood.score - prev.mood.score) >= BIG_CHANGE,
      ),
    };
  });

  const bigDays = points.filter((p) => p.big);

  // 월간 색 분포: 일기별 대표색 비율을 합쳐서 많이 쓴 색 8개
  const monthColors = (() => {
    const total = new Map<string, number>();
    analyzed.forEach(({ mood }) => {
      mood.palette.forEach((hex, i) => {
        total.set(hex, (total.get(hex) ?? 0) + (mood.paletteRatios[i] ?? 0));
      });
    });
    const top = [...total.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8);
    const sum = top.reduce((acc, [, v]) => acc + v, 0) || 1;
    return top.map(([hex, v]) => ({ hex, ratio: v / sum }));
  })();

  const daysInMonth = current
    ? new Date(current.year, current.month, 0).getDate()
    : 31;
  const index = current ? months.indexOf(ymKey(current)) : -1;

  const moveMonth = (step: number) => {
    const key = months[index + step];
    if (key) setCurrent({ year: Math.floor(key / 100), month: key % 100 });
  };

  const pendingCount = monthDiaries.filter(
    (d) => moods[d.id] === "loading",
  ).length;

  return (
    <main className="dd-page">
      <header className="dd-topbar">
        <button
          type="button"
          className="icon-btn"
          onClick={() => navigate(-1)}
          aria-label="뒤로 가기"
        >
          <ArrowLeft size={22} aria-hidden="true" />
        </button>

        <h1>내 무드 트래커</h1>
      </header>

      <div className="dd-body">
        <p className="mood-intro-text">
          그림의 명도와 채도로 계산한 Pleasure 지수(0.69×명도 + 0.22×채도)를 한
          달 단위로 볼 수 있어요.
        </p>

        {loadError && <p className="dd-error">{loadError}</p>}

        {diaries === null && !loadError && (
          <div className="skeleton" style={{ height: 260, borderRadius: 20 }} />
        )}

        {diaries?.length === 0 && (
          <div className="dd-state">아직 발행한 그림일기가 없어요.</div>
        )}

        {current && diaries && diaries.length > 0 && (
          <>
            {/* 월 선택 + 요약 */}
            <section className="dd-score mood-month">
              <div className="mood-month-nav">
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => moveMonth(-1)}
                  disabled={index <= 0}
                  aria-label="이전 달"
                >
                  <ChevronLeft size={20} aria-hidden="true" />
                </button>
                <strong>
                  {current.year}년 {current.month}월
                </strong>
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => moveMonth(1)}
                  disabled={index < 0 || index >= months.length - 1}
                  aria-label="다음 달"
                >
                  <ChevronRight size={20} aria-hidden="true" />
                </button>
              </div>

              <div className="mood-month-stats">
                <div>
                  <small>그린 일기</small>
                  <strong>{monthDiaries.length}개</strong>
                </div>
                <div>
                  <small>평균 Pleasure 지수</small>
                  <strong>
                    {average ?? "-"}
                    {average !== null && <small>점</small>}
                  </strong>
                </div>
                <div>
                  <small>크게 달라진 날</small>
                  <strong>{bigDays.length}일</strong>
                </div>
              </div>

              <div className="mood-month-block">
                <div className="mood-month-label">
                  Pleasure 지수 추이
                  {pendingCount > 0 && (
                    <small> · 분석 중 {pendingCount}개</small>
                  )}
                </div>
                {points.length > 0 ? (
                  <MoodMonthChart points={points} daysInMonth={daysInMonth} />
                ) : (
                  <div
                    className="skeleton"
                    style={{ height: 180, borderRadius: 12 }}
                  />
                )}
                <p className="mood-chart-legend">
                  <span className="dot big" /> 직전 일기보다 {BIG_CHANGE}점 이상
                  달라진 날 · 점을 누르면 그 일기로 이동해요
                </p>
              </div>

              {monthColors.length > 0 && (
                <div className="mood-month-block">
                  <div className="mood-month-label">이번 달 색 분포</div>
                  <div className="mood-color-bar" aria-label="이번 달 색 분포">
                    {monthColors.map((c) => (
                      <span
                        key={c.hex}
                        style={{ background: c.hex, flexGrow: c.ratio }}
                        title={`${c.hex} ${Math.round(c.ratio * 100)}%`}
                      />
                    ))}
                  </div>
                  <div className="mood-color-legend">
                    {monthColors.slice(0, 5).map((c) => (
                      <span key={c.hex}>
                        <i style={{ background: c.hex }} />
                        {Math.round(c.ratio * 100)}%
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {bigDays.length > 0 && (
                <div className="mood-month-block">
                  <div className="mood-month-label">색이 크게 달라진 날</div>
                  <ul className="mood-big-list">
                    {bigDays.map((p) => (
                      <li key={p.diaryId}>
                        <Link to={`/diary/${p.diaryId}`}>
                          <span>
                            {current.month}월 {p.day}일
                          </span>
                          <strong>{p.title}</strong>
                          <em>{p.score}점</em>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </section>

            {/* 일기별 상세 */}
            {[...monthDiaries].reverse().map((diary) => {
              const mood = moods[diary.id];

              return (
                <article key={diary.id} className="dd-score mood-item">
                  <div className="mood-item-head">
                    <small>{formatDate(diary.createdAt)}</small>
                    <Link to={`/diary/${diary.id}`} className="mood-item-title">
                      {diary.title || "제목 없음"}
                    </Link>
                  </div>

                  {mood === "error" ? (
                    <p className="mood-item-error">
                      이 그림은 분석할 수 없어요.
                    </p>
                  ) : typeof mood === "object" ? (
                    <MoodSummary mood={mood} />
                  ) : (
                    <div
                      className="skeleton"
                      style={{ height: 96, borderRadius: 12 }}
                    />
                  )}
                </article>
              );
            })}
          </>
        )}
      </div>
    </main>
  );
}
