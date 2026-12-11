import type { MoodResult } from "../utils/mood";

// 무드 지수 + 막대 + 대표색 + 수치 3개 (상세 패널과 트래커에서 같이 씀)
export default function MoodSummary({ mood }: { mood: MoodResult }) {
  return (
    <div className="mood-summary">
      <div className="mood-score">
        <div className="mood-score-head">
          <span className="mood-label">{mood.label}</span>
          <span className="mood-index-name">Pleasure 지수</span>
          <strong>
            {mood.score}
            <small>점</small>
          </strong>
        </div>
        <div className="mood-bar" aria-hidden="true">
          <span style={{ width: `${mood.score}%` }} />
        </div>
      </div>

      {mood.palette.length > 0 && (
        <div className="mood-palette" aria-label="대표색">
          {mood.palette.map((color) => (
            <span
              key={color}
              className="mood-swatch"
              style={{ background: color }}
              title={color}
            />
          ))}
        </div>
      )}

      <dl className="mood-stats">
        <div>
          <dt>명도</dt>
          <dd>{mood.brightness}%</dd>
        </div>
        <div>
          <dt>채도</dt>
          <dd>{mood.saturation}%</dd>
        </div>
        <div>
          <dt>무채색 비율</dt>
          <dd>{mood.achromatic}%</dd>
        </div>
      </dl>
    </div>
  );
}
