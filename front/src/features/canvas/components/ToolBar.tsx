import { Undo2, Redo2, Pen, Eraser, Pipette, PaintBucket } from "lucide-react";

import ToolButton from "./ToolButton";
import BrushSlider from "./BrushSlider";

import { useCanvasStore } from "../store/canvasStore";

export default function Toolbar() {
  const {
    tool,
    setTool,

    brushSize,
    setBrushSize,

    opacity,
    setOpacity,

    undo,
    redo,

    undoStack,
    redoStack,
  } = useCanvasStore();

  return (
    <div className="canvas-toolbar-inner">
      {/* ======================================
          HISTORY
      ======================================= */}
      <section className="canvas-tool-panel">
        <div className="canvas-panel-titlebar">
          <span>기록</span>

          {/* <div className="canvas-panel-buttons">
            <span />
            <span />
          </div> */}
        </div>

        <div className="canvas-tool-panel-content">
          <div className="history-buttons">
            <ToolButton onClick={undo} disabled={undoStack.length === 0}>
              <Undo2 size={18} />
              <span>되돌리기</span>
            </ToolButton>

            <ToolButton onClick={redo} disabled={redoStack.length === 0}>
              <Redo2 size={18} />
              <span>다시</span>
            </ToolButton>
          </div>
        </div>
      </section>

      {/* ======================================
          TOOLS
      ======================================= */}
      <section className="canvas-tool-panel">
        <div className="canvas-panel-titlebar">
          <span>도구</span>

          {/* <div className="canvas-panel-buttons">
            <span />
            <span />
          </div> */}
        </div>

        <div className="canvas-tool-panel-content">
          <div className="drawing-tools">
            <ToolButton active={tool === "pen"} onClick={() => setTool("pen")}>
              <Pen size={18} />
              <span>펜</span>
            </ToolButton>

            <ToolButton
              active={tool === "eraser"}
              onClick={() => setTool("eraser")}
            >
              <Eraser size={18} />
              <span>지우개</span>
            </ToolButton>

            <ToolButton
              active={tool === "eyedropper"}
              onClick={() => setTool("eyedropper")}
            >
              <Pipette size={18} />
              <span>스포이드</span>
            </ToolButton>

            <ToolButton
              active={tool === "bucket"}
              onClick={() => setTool("bucket")}
            >
              <PaintBucket size={18} />
              <span>채우기</span>
            </ToolButton>
          </div>
        </div>
      </section>

      {/* ======================================
          BRUSH SETTINGS
      ======================================= */}
      <section className="canvas-tool-panel">
        <div className="canvas-panel-titlebar">
          <span>브러시</span>

          {/* <div className="canvas-panel-buttons">
            <span />
            <span />
          </div> */}
        </div>

        <div className="canvas-tool-panel-content">
          <div className="brush-settings">
            <BrushSlider
              label="크기"
              min={1}
              max={30}
              value={brushSize}
              onChange={setBrushSize}
            />

            <BrushSlider
              label="투명도"
              min={0}
              max={100}
              value={opacity}
              onChange={setOpacity}
            />
          </div>
        </div>
      </section>
    </div>
  );
}
