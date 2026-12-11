package com.drawingdiary.backend.domain.ai.dto;

import java.util.List;

/**
 * 그림의 시각적 특성 (AI 서버 POST /api/ai/visual 응답 그대로). OpenCV 계산이라 Gemini를 쓰지 않는다.
 *
 * @param colorRatio          그림 영역 중 유채색 비율 0~1
 * @param colorEntropy        색 다양성 0~1
 * @param colorConcentration  가장 많이 쓴 색의 비율 0~1. 유채색이 없으면 null
 * @param canvasUsage         그림이 차지하는 경계 상자의 화면 비율 0~1
 * @param pixelCoverage       실제로 칠해진 픽셀 비율 0~1
 * @param centerX             그림 무게중심 x (0=왼쪽, 1=오른쪽)
 * @param centerY             그림 무게중심 y (0=위, 1=아래)
 * @param spatialDistribution 화면을 3×3으로 나눈 칸별 칠해진 비율 [행][열]
 */
public record VisualAnalysisResponse(
        Double colorRatio,
        Double colorEntropy,
        Double colorConcentration,
        Double canvasUsage,
        Double pixelCoverage,
        Double centerX,
        Double centerY,
        List<List<Double>> spatialDistribution
) {
}
