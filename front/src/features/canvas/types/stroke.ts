import type { Tool } from "./tool";

export interface Stroke {
  id: string;

  layerId: string;
  authorId: string; //협업용

  points: number[];

  color: string;
  strokeWidth: number;
  opacity: number;

  tool: Tool;

  // 채우기(bucket) 결과: 칠해진 영역을 이미지로 저장
  fill?: {
    src: string; // data URL (PNG)
    x: number;
    y: number;
    width: number;
    height: number;
  };
}
