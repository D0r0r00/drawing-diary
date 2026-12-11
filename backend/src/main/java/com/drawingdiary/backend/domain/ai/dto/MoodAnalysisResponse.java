package com.drawingdiary.backend.domain.ai.dto;

import java.util.List;

/**
 * 그림 무드 분석 (AI 서버 POST /api/ai/mood 응답 그대로). OpenCV 계산이라 Gemini를 쓰지 않는다.
 * 흰 배경을 뺀 그림 영역만 본다.
 *
 * @param brightness      평균 명도 0~1
 * @param saturation      평균 채도 0~1
 * @param achromaticRatio 무채색(채도가 매우 낮은) 픽셀 비율 0~1
 * @param pleasureIndex   0.69 × 명도 + 0.22 × 채도 (밝고 선명할수록 높다)
 * @param dominantColors  많이 쓴 색 최대 5개
 */
public record MoodAnalysisResponse(
        Double brightness,
        Double saturation,
        Double achromaticRatio,
        Double pleasureIndex,
        List<DominantColor> dominantColors
) {
    /**
     * @param hex   "#RRGGBB" (32단위로 양자화된 색)
     * @param ratio 그림 영역에서 차지하는 비율 0~1
     */
    public record DominantColor(String hex, Double ratio) {
    }
}
