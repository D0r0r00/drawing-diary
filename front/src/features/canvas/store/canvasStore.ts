import { create } from "zustand";

import type { Stroke } from "../types/stroke";
import type { Tool } from "../types/tool";
import type { CanvasLayer } from "../types/layer";

interface CanvasStore {
  // ===========================
  // Tool
  // ===========================

  tool: Tool;
  setTool: (tool: Tool) => void;

  // ===========================
  // Brush
  // ===========================

  color: string;
  brushSize: number;
  opacity: number;

  setColor: (color: string) => void;
  setBrushSize: (size: number) => void;
  setOpacity: (opacity: number) => void;

  // ===========================
  // Layer
  // ===========================

  layers: CanvasLayer[];
  selectedLayerId: string;

  addLayer: () => void;
  removeLayer: (layerId: string) => void;
  selectLayer: (layerId: string) => void;

  toggleLayerVisibility: (layerId: string) => void;
  setLayerOpacity: (layerId: string, opacity: number) => void;

  moveLayerUp: (layerId: string) => void;
  moveLayerDown: (layerId: string) => void;

  // ===========================
  // Stroke
  // ===========================

  addStroke: (stroke: Stroke) => void;
  updateStroke: (strokeId: string, points: number[]) => void;

  // 실시간 협업: 받은 획 추가 / 받은 획 전부 지우기(재연결 시)
  addRemoteStroke: (stroke: Stroke) => void;
  clearRemoteStrokes: () => void;

  // ===========================
  // History
  // ===========================

  undoStack: Stroke[];
  redoStack: Stroke[];

  undo: () => void;
  redo: () => void;

  // ===========================
  // Recent Colors
  // ===========================

  recentColors: string[];
  addRecentColor: (color: string) => void;

  // ===========================
  // Canvas Image
  // ===========================

  canvasImageData: string | null;

  setCanvasImageData: (imageData: string | null) => void;
  resetCanvas: () => void;
}

const createLayer = (name: string): CanvasLayer => ({
  id: crypto.randomUUID(),
  name,
  visible: true,
  opacity: 100,
  strokes: [],
});

export const useCanvasStore = create<CanvasStore>((set) => {
  const initialLayer = createLayer("Layer 1");

  return {
    // ===========================
    // Tool
    // ===========================

    tool: "pen",

    setTool: (tool) =>
      set({
        tool,
      }),

    // ===========================
    // Brush
    // ===========================

    color: "#000000",

    brushSize: 5,

    opacity: 100,

    setColor: (color) =>
      set({
        color,
      }),

    setBrushSize: (brushSize) =>
      set({
        brushSize,
      }),

    setOpacity: (opacity) =>
      set({
        opacity,
      }),

    // ===========================
    // Layer
    // ===========================

    layers: [initialLayer],

    selectedLayerId: initialLayer.id,

    addLayer: () =>
      set((state) => {
        const newLayer = createLayer(`Layer ${state.layers.length + 1}`);

        return {
          layers: [...state.layers, newLayer],
          selectedLayerId: newLayer.id,
        };
      }),

    removeLayer: (layerId) =>
      set((state) => {
        // 최소 하나의 레이어 유지
        if (state.layers.length <= 1) {
          return state;
        }

        const layerIndex = state.layers.findIndex(
          (layer) => layer.id === layerId,
        );

        if (layerIndex === -1) {
          return state;
        }

        const newLayers = state.layers.filter((layer) => layer.id !== layerId);

        let newSelectedLayerId = state.selectedLayerId;

        // 현재 선택된 레이어를 삭제한 경우
        if (state.selectedLayerId === layerId) {
          const nextLayer = newLayers[layerIndex] ?? newLayers[layerIndex - 1];

          newSelectedLayerId = nextLayer.id;
        }

        return {
          layers: newLayers,
          selectedLayerId: newSelectedLayerId,
        };
      }),

    selectLayer: (layerId) =>
      set((state) => {
        const exists = state.layers.some((layer) => layer.id === layerId);

        if (!exists) {
          return state;
        }

        return {
          selectedLayerId: layerId,
        };
      }),

    // ===========================
    // Layer Visibility
    // ===========================

    toggleLayerVisibility: (layerId) =>
      set((state) => ({
        layers: state.layers.map((layer) =>
          layer.id === layerId
            ? {
                ...layer,
                visible: !layer.visible,
              }
            : layer,
        ),
      })),

    // ===========================
    // Layer Opacity
    // ===========================

    setLayerOpacity: (layerId, opacity) =>
      set((state) => ({
        layers: state.layers.map((layer) =>
          layer.id === layerId
            ? {
                ...layer,
                opacity,
              }
            : layer,
        ),
      })),

    // ===========================
    // Move Layer Up
    // ===========================

    moveLayerUp: (layerId) =>
      set((state) => {
        const index = state.layers.findIndex((layer) => layer.id === layerId);

        if (index <= 0) {
          return state;
        }

        const newLayers = [...state.layers];

        [newLayers[index - 1], newLayers[index]] = [
          newLayers[index],
          newLayers[index - 1],
        ];

        return {
          layers: newLayers,
        };
      }),

    // ===========================
    // Move Layer Down
    // ===========================

    moveLayerDown: (layerId) =>
      set((state) => {
        const index = state.layers.findIndex((layer) => layer.id === layerId);

        if (index >= state.layers.length - 1) {
          return state;
        }

        const newLayers = [...state.layers];

        [newLayers[index], newLayers[index + 1]] = [
          newLayers[index + 1],
          newLayers[index],
        ];

        return {
          layers: newLayers,
        };
      }),

    // ===========================
    // Stroke
    // ===========================

    addStroke: (stroke) =>
      set((state) => {
        const updatedLayers = state.layers.map((layer) => {
          if (layer.id !== state.selectedLayerId) {
            return layer;
          }

          return {
            ...layer,
            strokes: [...layer.strokes, stroke],
          };
        });

        return {
          layers: updatedLayers,

          // 그린 순서 기록
          undoStack: [...state.undoStack, stroke],

          // 새로운 Stroke가 생기면 Redo 초기화
          redoStack: [],
        };
      }),

    // 다른 멤버의 획: 맨 위 레이어(기본 Layer 1)에 추가, undo 기록에는 넣지 않음
    addRemoteStroke: (stroke) =>
      set((state) => {
        const target = state.layers[0];
        if (!target) return state;

        return {
          layers: state.layers.map((layer) =>
            layer.id === target.id
              ? {
                  ...layer,
                  strokes: [
                    ...layer.strokes,
                    { ...stroke, layerId: target.id, remote: true },
                  ],
                }
              : layer,
          ),
        };
      }),

    clearRemoteStrokes: () =>
      set((state) => ({
        layers: state.layers.map((layer) => ({
          ...layer,
          strokes: layer.strokes.filter((stroke) => !stroke.remote),
        })),
      })),

    // Stroke의 points 업데이트
    updateStroke: (strokeId, points) =>
      set((state) => ({
        layers: state.layers.map((layer) => ({
          ...layer,

          strokes: layer.strokes.map((stroke) =>
            stroke.id === strokeId
              ? {
                  ...stroke,
                  points,
                }
              : stroke,
          ),
        })),
      })),

    // ===========================
    // History
    // ===========================

    undoStack: [],

    redoStack: [],

    // ===========================
    // Undo
    // ===========================

    undo: () =>
      set((state) => {
        if (state.undoStack.length === 0) {
          return state;
        }

        const recorded = state.undoStack[state.undoStack.length - 1];

        // undoStack에는 그리기 시작 순간(점 1개)의 복사본이 들어 있으므로,
        // 레이어에 있는 "다 그린" 최신 획을 찾아 redo용으로 보관해야 함
        const lastStroke =
          state.layers
            .flatMap((layer) => layer.strokes)
            .find((stroke) => stroke.id === recorded.id) ?? recorded;

        const updatedLayers = state.layers.map((layer) => ({
          ...layer,

          strokes: layer.strokes.filter(
            (stroke) => stroke.id !== lastStroke.id,
          ),
        }));

        return {
          layers: updatedLayers,

          undoStack: state.undoStack.slice(0, -1),

          redoStack: [...state.redoStack, lastStroke],
        };
      }),

    // ===========================
    // Redo
    // ===========================

    redo: () =>
      set((state) => {
        if (state.redoStack.length === 0) {
          return state;
        }

        const stroke = state.redoStack[state.redoStack.length - 1];

        // Stroke가 원래 속했던 Layer 찾기
        const targetLayer = state.layers.find(
          (layer) => layer.id === stroke.layerId,
        );

        // 현재 구조에서는 삭제된 Layer에 대한
        // 복구까지는 아직 처리하지 않음
        if (!targetLayer) {
          return state;
        }

        const updatedLayers = state.layers.map((layer) => {
          if (layer.id !== targetLayer.id) {
            return layer;
          }

          return {
            ...layer,
            strokes: [...layer.strokes, stroke],
          };
        });

        return {
          layers: updatedLayers,

          undoStack: [...state.undoStack, stroke],

          redoStack: state.redoStack.slice(0, -1),
        };
      }),

    // ===========================
    // Recent Colors
    // ===========================

    recentColors: [],

    addRecentColor: (color) =>
      set((state) => {
        const colors = state.recentColors.filter(
          (currentColor) => currentColor !== color,
        );

        return {
          recentColors: [color, ...colors].slice(0, 16),
        };
      }),

    // ===========================
    // Canvas Image
    // ===========================

    canvasImageData: null,

    // 저장된 Canvas 이미지 설정
    setCanvasImageData: (imageData) =>
      set({
        canvasImageData: imageData,
      }),

    // Canvas 초기화
    resetCanvas: () =>
      set(() => {
        const newLayer = createLayer("Layer 1");

        return {
          layers: [newLayer],
          selectedLayerId: newLayer.id,

          undoStack: [],
          redoStack: [],

          canvasImageData: null,
        };
      }),
  };
});
