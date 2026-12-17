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

  // 다른 멤버가 그려서 실시간으로 받은 획 (내 되돌리기 대상이 아님)
  remote?: boolean;

  // 채우기(bucket) 결과: 칠해진 영역을 이미지로 저장
  fill?: {
    src: string; // data URL (PNG)
    x: number;
    y: number;
    width: number;
    height: number;
    // 실시간 전송용: 클릭한 위치와 사용자가 고른 투명도(0~100)
    seed?: { x: number; y: number };
    seedOpacity: number;
  };
}
