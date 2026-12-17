import Konva from "konva";

import { useCanvasStore } from "../store/canvasStore";
import { emitLocalStroke } from "../realtime/strokeBus";
import { floodFill } from "../utils/floodFill";
import type { FillResult } from "../utils/floodFill";
import type { Stroke } from "../types/stroke";

// 내보내기 때 숨기는 AI 가이드 레이어 이름 (CanvasStage와 동일)
const GUIDE_LAYER_NAME = "guide-layer";

// 지금 화면(가이드 제외)을 기준으로 (x, y)에서 채울 영역 계산
// 실시간으로 받은 채우기도 같은 함수로 다시 칠한다
export function computeFill(
  stage: Konva.Stage,
  x: number,
  y: number,
  color: string,
  opacity: number,
): FillResult | null {
  const guide = stage.findOne(`.${GUIDE_LAYER_NAME}`);
  const guideWasVisible = guide?.isVisible() ?? false;
  if (guide && guideWasVisible) guide.hide();

  let canvas: HTMLCanvasElement;
  try {
    canvas = stage.toCanvas({ pixelRatio: 1 });
  } finally {
    if (guide && guideWasVisible) guide.show();
  }

  return floodFill(canvas, x, y, color, opacity);
}

export default function useBucket() {
  const { color, opacity, layers, selectedLayerId, addStroke, addRecentColor } =
    useCanvasStore();

  const fill = (stage: Konva.Stage) => {
    const point = stage.getPointerPosition();
    if (!point) return;

    const selectedLayer = layers.find((layer) => layer.id === selectedLayerId);
    if (!selectedLayer || selectedLayer.locked || !selectedLayer.visible)
      return;

    const result = computeFill(stage, point.x, point.y, color, opacity);
    if (!result) return;

    const stroke: Stroke = {
      id: crypto.randomUUID(),
      layerId: selectedLayerId,
      authorId: "local-user",
      points: [],
      color,
      strokeWidth: 0,
      opacity: 100, // 투명도는 이미지에 이미 반영됨
      tool: "bucket",
      fill: {
        ...result,
        seed: { x: point.x, y: point.y },
        seedOpacity: opacity,
      },
    };

    // 일반 획처럼 추가 → 되돌리기/다시하기도 그대로 동작
    addStroke(stroke);
    addRecentColor(color);

    // 실시간 협업: 다른 멤버에게 전달
    emitLocalStroke(stroke);
  };

  return { fill };
}
