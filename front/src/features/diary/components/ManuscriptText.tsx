import { useEffect, useMemo, useRef, useState } from "react";

interface ManuscriptTextProps {
  text: string;
  minRows?: number;
  className?: string;
}

// 그림일기 아래 칸처럼 원고지 한 칸에 한 글자씩 써 주는 컴포넌트
// - 칸 크기는 CSS 변수 --cell 로 조절
// - 줄바꿈(\n)은 남은 칸을 비우고 다음 줄로
export default function ManuscriptText({
  text,
  minRows = 3,
  className = "",
}: ManuscriptTextProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [layout, setLayout] = useState({ cols: 0, cell: 32 });

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;

    const measure = () => {
      const cell =
        parseFloat(getComputedStyle(el).getPropertyValue("--cell")) || 32;
      const cols = Math.max(1, Math.floor(el.clientWidth / cell));
      setLayout((prev) =>
        prev.cols === cols && prev.cell === cell ? prev : { cols, cell },
      );
    };

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);

    return () => observer.disconnect();
  }, []);

  const cells = useMemo(() => {
    const { cols } = layout;
    if (!cols) return [];

    const out: string[] = [];
    let lastWasBreak = false;

    for (const ch of Array.from(text.replace(/\r\n?/g, "\n"))) {
      if (ch === "\n") {
        const col = out.length % cols;
        // 줄 중간이면 남은 칸 비우기, 빈 줄(연속 줄바꿈)이면 한 줄 통째로 비우기
        if (col > 0) out.push(...Array(cols - col).fill(""));
        else if (lastWasBreak || out.length === 0)
          out.push(...Array(cols).fill(""));
        lastWasBreak = true;
        continue;
      }

      out.push(ch === " " || ch === "\t" ? "" : ch);
      lastWasBreak = false;
    }

    // 마지막 줄 채우고 최소 줄 수 맞추기
    const rows = Math.max(minRows, Math.ceil(out.length / cols));
    while (out.length < rows * cols) out.push("");

    return out;
  }, [text, layout, minRows]);

  return (
    <div ref={wrapRef} className={`ms-wrap ${className}`}>
      {/* 스크린리더용 원문 */}
      <p className="ms-sr">{text}</p>

      <div
        className="ms-grid"
        aria-hidden="true"
        style={{
          gridTemplateColumns: `repeat(${layout.cols || 1}, ${layout.cell}px)`,
        }}
      >
        {cells.map((ch, i) => (
          <span key={i} className="ms-cell">
            {ch}
          </span>
        ))}
      </div>
    </div>
  );
}
