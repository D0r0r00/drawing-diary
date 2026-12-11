// TODO: 레이어 전체를 하나의 결과물로 합성한 뒤 opacity를 적용하도록 개선 필요.
// 현재는 Stroke 단위 합성으로 인해 겹친 부분의 농도가 달라짐

import { forwardRef, useEffect, useMemo, useRef, useState } from "react";
import Konva from "konva";
import { Stage, Layer, Line, Image as KonvaImage } from "react-konva";

import useCanvas from "../hooks/useCanvas";
import FillImage from "./FillImage";
import { useCanvasStore } from "../store/canvasStore";
import { useGuideStore } from "../store/guideStore";
import { toImageSrc } from "../utils/draftRooms";

const CANVAS_WIDTH = 1000;
const CANVAS_HEIGHT = 700;

// 내보내기(발행/임시저장) 때 이 이름의 레이어를 숨김
export const GUIDE_LAYER_NAME = "guide-layer";

const CanvasStage = forwardRef<Konva.Stage, object>((_, ref) => {
  const { layers, startDrawing, draw, endDrawing } = useCanvas();

  // 캔버스는 1000x700 고정 해상도로 그리고, 화면 폭에 맞춰 CSS로 축소해서 보여줌
  // (transform scale은 Konva가 포인터 좌표를 자동 보정해줌)
  const wrapperRef = useRef<HTMLDivElement>(null);
  const [viewScale, setViewScale] = useState(1);

  useEffect(() => {
    const element = wrapperRef.current;

    if (!element) return;

    const update = () => setViewScale(element.clientWidth / CANVAS_WIDTH);

    update();

    const observer = new ResizeObserver(update);

    observer.observe(element);

    return () => observer.disconnect();
  }, []);

  // 저장된 Canvas 이미지 데이터
  const canvasImageData = useCanvasStore((state) => state.canvasImageData);

  // Base64 이미지를 Konva에서 사용할 수 있도록 Image 객체로 변환
  const [savedImage, setSavedImage] = useState<HTMLImageElement | null>(null);

  // AI 선화 가이드 (밑그림)
  const guideUrl = useGuideStore((state) => state.imageUrl);
  const guideOpacity = useGuideStore((state) => state.opacity);
  const guideVisible = useGuideStore((state) => state.visible);

  const [guideImage, setGuideImage] = useState<HTMLImageElement | null>(null);

  // ========================================
  // 저장된 Canvas 이미지 불러오기
  // ========================================

  useEffect(() => {
    if (!canvasImageData) {
      setSavedImage(null);
      return;
    }

    const image = new window.Image();

    // Base64 문자열 / Data URL / 이중 인코딩 모두 처리
    const imageUrl = toImageSrc(canvasImageData);

    image.onload = () => {
      setSavedImage(image);
    };

    image.onerror = () => {
      console.error("저장된 Canvas 이미지 로딩 실패");
      setSavedImage(null);
    };

    image.src = imageUrl;

    return () => {
      image.onload = null;
      image.onerror = null;
    };
  }, [canvasImageData]);

  // ========================================
  // AI 가이드 이미지 불러오기 (blob URL)
  // ========================================

  useEffect(() => {
    if (!guideUrl) {
      setGuideImage(null);
      return;
    }

    const image = new window.Image();

    image.onload = () => {
      setGuideImage(image);
    };

    image.onerror = () => {
      console.error("AI 가이드 이미지 로딩 실패");
      setGuideImage(null);
    };

    image.src = guideUrl;

    return () => {
      image.onload = null;
      image.onerror = null;
    };
  }, [guideUrl]);

  // 가이드를 캔버스 안에 비율 유지하며 가운데 배치
  const guideFrame = useMemo(() => {
    if (!guideImage) return null;

    const scale = Math.min(
      CANVAS_WIDTH / guideImage.width,
      CANVAS_HEIGHT / guideImage.height,
    );

    const width = guideImage.width * scale;
    const height = guideImage.height * scale;

    return {
      x: (CANVAS_WIDTH - width) / 2,
      y: (CANVAS_HEIGHT - height) / 2,
      width,
      height,
    };
  }, [guideImage]);

  return (
    <div className="canvas-stage-wrapper" ref={wrapperRef}>
      <div
        className="canvas-stage-scaler"
        style={{ transform: `scale(${viewScale})` }}
      >
        <Stage
          ref={ref}
          width={CANVAS_WIDTH}
          height={CANVAS_HEIGHT}
          onPointerDown={(e) => {
            e.evt.preventDefault();

            const stage = e.target.getStage();

            if (!stage) return;

            startDrawing(stage);
          }}
          onPointerMove={(e) => {
            e.evt.preventDefault();

            const stage = e.target.getStage();

            if (!stage) return;

            draw(stage);
          }}
          onPointerUp={(e) => {
            e.evt.preventDefault();

            endDrawing();
          }}
          onPointerLeave={endDrawing}
        >
          {/* ========================================
            AI 가이드 Layer (가장 아래, 내보내기에서 제외)
        ======================================== */}

          {guideImage && guideFrame && (
            <Layer
              name={GUIDE_LAYER_NAME}
              listening={false}
              visible={guideVisible}
              opacity={guideOpacity / 100}
            >
              <KonvaImage
                image={guideImage}
                x={guideFrame.x}
                y={guideFrame.y}
                width={guideFrame.width}
                height={guideFrame.height}
                listening={false}
              />
            </Layer>
          )}

          {/* ========================================
            저장된 이미지 Layer
            기존 그림을 배경 이미지로 표시
        ======================================== */}

          {savedImage && (
            <Layer listening={false}>
              <KonvaImage
                image={savedImage}
                x={0}
                y={0}
                width={CANVAS_WIDTH}
                height={CANVAS_HEIGHT}
                listening={false}
              />
            </Layer>
          )}

          {/* ========================================
            Drawing Layers
            기존 레이어 및 Stroke 렌더링
        ======================================== */}

          {[...layers].reverse().map((canvasLayer) => (
            <Layer
              key={canvasLayer.id}
              visible={canvasLayer.visible}
              opacity={canvasLayer.opacity / 100}
            >
              {canvasLayer.strokes.map((stroke) =>
                stroke.tool === "bucket" ? (
                  <FillImage key={stroke.id} stroke={stroke} />
                ) : (
                  <Line
                    key={stroke.id}
                    points={stroke.points}
                    stroke={stroke.color}
                    strokeWidth={stroke.strokeWidth}
                    opacity={stroke.opacity / 100}
                    lineCap="round"
                    lineJoin="round"
                    tension={0.5}
                    globalCompositeOperation={
                      stroke.tool === "eraser"
                        ? "destination-out"
                        : "source-over"
                    }
                  />
                ),
              )}
            </Layer>
          ))}
        </Stage>
      </div>
    </div>
  );
});

CanvasStage.displayName = "CanvasStage";

export default CanvasStage;
