import { useNavigate } from "react-router-dom";

export interface MoodPoint {
  diaryId: number;
  day: number; // 1~31
  score: number; // Pleasure 0~100
  title: string;
  big: boolean; // 직전 일기 대비 크게 달라진 날
}

interface MoodMonthChartProps {
  points: MoodPoint[];
  daysInMonth: number;
}

const W = 640;
const H = 220;
const PAD = { top: 20, right: 16, bottom: 30, left: 34 };

// 월간 Pleasure 지수 추이 (SVG 꺾은선). 점을 누르면 그 일기로 이동
export default function MoodMonthChart({
  points,
  daysInMonth,
}: MoodMonthChartProps) {
  const navigate = useNavigate();

  const innerW = W - PAD.left - PAD.right;
  const innerH = H - PAD.top - PAD.bottom;

  const x = (day: number) =>
    PAD.left + ((day - 1) / Math.max(1, daysInMonth - 1)) * innerW;
  const y = (score: number) => PAD.top + (1 - score / 100) * innerH;

  const sorted = [...points].sort((a, b) => a.day - b.day);
  const path = sorted
    .map(
      (p, i) =>
        `${i === 0 ? "M" : "L"}${x(p.day).toFixed(1)},${y(p.score).toFixed(1)}`,
    )
    .join(" ");

  const ticks = [0, 25, 50, 75, 100];
  const dayTicks = [1, 8, 15, 22, daysInMonth];

  return (
    <svg
      className="mood-chart"
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label="월간 Pleasure 지수 추이"
    >
      {ticks.map((t) => (
        <g key={t}>
          <line
            x1={PAD.left}
            x2={W - PAD.right}
            y1={y(t)}
            y2={y(t)}
            className="mood-chart-grid"
          />
          <text
            x={PAD.left - 8}
            y={y(t) + 4}
            className="mood-chart-axis"
            textAnchor="end"
          >
            {t}
          </text>
        </g>
      ))}

      {dayTicks.map((d) => (
        <text
          key={d}
          x={x(d)}
          y={H - 8}
          className="mood-chart-axis"
          textAnchor="middle"
        >
          {d}일
        </text>
      ))}

      {sorted.length > 1 && <path d={path} className="mood-chart-line" />}

      {sorted.map((p) => (
        <g
          key={p.diaryId}
          className="mood-chart-point"
          onClick={() => navigate(`/diary/${p.diaryId}`)}
          role="link"
          tabIndex={0}
          aria-label={`${p.day}일 ${p.title} ${p.score}점`}
          onKeyDown={(e) => {
            if (e.key === "Enter") navigate(`/diary/${p.diaryId}`);
          }}
        >
          <title>{`${p.day}일 · ${p.title} · ${p.score}점`}</title>
          {/* 누르기 쉬운 투명 영역 */}
          <circle cx={x(p.day)} cy={y(p.score)} r={14} fill="transparent" />
          <circle
            cx={x(p.day)}
            cy={y(p.score)}
            r={p.big ? 7 : 5}
            className={p.big ? "dot big" : "dot"}
          />
          {p.big && (
            <text
              x={x(p.day)}
              y={y(p.score) - 13}
              className="mood-chart-big"
              textAnchor="middle"
            >
              {p.score}
            </text>
          )}
        </g>
      ))}
    </svg>
  );
}
