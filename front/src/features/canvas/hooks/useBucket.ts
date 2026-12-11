import Konva from "konva";

import { useCanvasStore } from "../store/canvasStore";
import { floodFill } from "../utils/floodFill";
import type { Stroke } from "../types/stroke";

// 내보내기 때 숨기는 AI 가이드 레이어 이름 (CanvasStage와 동일)
const GUIDE_LAYER_NAME = "guide-layer";

export default function useBucket() {
  const { color, opacity, layers, selectedLayerId, addStroke, addRecentColor } =
    useCanvasStore();

  const fill = (stage: Konva.Stage) => {
    const point = stage.getPointerPosition();
    if (!point) return;

    const selectedLayer = layers.find((layer) => layer.id === selectedLayerId);
    if (!selectedLayer || selectedLayer.locked || !selectedLayer.visible)
      return;

    // 가이드 밑그림은 영역 판단에서 제외 (발행 그림에는 가이드가 없으므로)
    const guide = stage.findOne(`.${GUIDE_LAYER_NAME}`);
    const guideWasVisible = guide?.isVisible() ?? false;
    if (guide && guideWasVisible) guide.hide();

    let canvas: HTMLCanvasElement;
    try {
      canvas = stage.toCanvas({ pixelRatio: 1 });
    } finally {
      if (guide && guideWasVisible) guide.show();
    }

    const result = floodFill(canvas, point.x, point.y, color, opacity);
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
      fill: result,
    };

    // 일반 획처럼 추가 → 되돌리기/다시하기도 그대로 동작
    addStroke(stroke);
    addRecentColor(color);
  };

  return { fill };
}
