import type { Stroke } from "../types/stroke";

// 획 하나를 다 그렸을 때 알려주는 작은 이벤트 버스
// 그리기 코드(useDrawing/useBucket)는 실시간 연결을 몰라도 되고 실시간 훅이 여기를 구독해서 서버로 보냄

type Listener = (stroke: Stroke) => void;

const listeners = new Set<Listener>();

export function emitLocalStroke(stroke: Stroke) {
  listeners.forEach((listener) => listener(stroke));
}

export function onLocalStroke(listener: Listener) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
