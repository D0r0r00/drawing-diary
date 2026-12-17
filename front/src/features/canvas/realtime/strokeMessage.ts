import type { Stroke } from "../types/stroke";
import type { Tool } from "../types/tool";

// 서버 명세(docs/API.md Realtime)의 메시지 형식
export interface StrokeMessage {
  senderId?: number;
  tool: string;
  color: string;
  size: number;
  opacity: number; // 0~1
  points: number[][]; // [[x, y], ...] 정수
}

const TOOLS: Tool[] = ["pen", "eraser", "eyedropper", "bucket"];

// 내 획 → 메시지 (평면 배열 [x1,y1,x2,y2..] → [[x,y],..], strokeWidth → size, 0~100 → 0~1)
export function toMessage(stroke: Stroke): StrokeMessage | null {
  // 채우기는 클릭한 점 하나만 보내고, 받는 쪽에서 같은 위치를 다시 칠한다
  if (stroke.tool === "bucket") {
    if (!stroke.fill?.seed) return null;
    return {
      tool: "bucket",
      color: stroke.color,
      size: 0,
      opacity: stroke.fill.seedOpacity / 100,
      points: [[Math.round(stroke.fill.seed.x), Math.round(stroke.fill.seed.y)]],
    };
  }

  const points: number[][] = [];
  for (let i = 0; i + 1 < stroke.points.length; i += 2) {
    points.push([Math.round(stroke.points[i]), Math.round(stroke.points[i + 1])]);
  }
  if (points.length === 0) return null;

  return {
    tool: stroke.tool,
    color: stroke.color,
    size: stroke.strokeWidth,
    opacity: Math.min(1, Math.max(0, stroke.opacity / 100)),
    points,
  };
}

// 받은 메시지 → 그릴 수 있는 획 (선 도구만. 채우기는 따로 처리)
export function fromMessage(message: StrokeMessage): Stroke | null {
  const tool = (TOOLS.includes(message.tool as Tool) ? message.tool : "pen") as Tool;
  const flat = (message.points ?? []).flatMap((p) =>
    Array.isArray(p) && p.length >= 2 ? [Number(p[0]), Number(p[1])] : [],
  );
  if (flat.length === 0) return null;

  // 점 하나짜리 획(콕 찍기)도 보이도록 아주 짧은 선으로
  if (flat.length === 2) flat.push(flat[0] + 0.1, flat[1]);

  return {
    id: crypto.randomUUID(),
    layerId: "",
    authorId: String(message.senderId ?? "remote"),
    points: flat,
    color: message.color || "#000000",
    strokeWidth: Number(message.size) || 1,
    opacity: Math.round((message.opacity ?? 1) * 100),
    tool,
    remote: true,
  };
}
