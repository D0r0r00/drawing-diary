package com.drawingdiary.backend.domain.ai.dto;

import java.util.List;

/**
 * 그림이 일기 내용을 얼마나 잘 표현했는지 (AI 서버 POST /api/ai/relevance 응답 그대로).
 * Gemini를 여러 번 호출하므로 느리고 비용이 든다.
 *
 * @param diaryElements      일기에서 뽑은 핵심 요소
 * @param imageDescription   AI가 본 그림 설명
 * @param matchedElements    그림에서 확인된 핵심 요소
 * @param totalElements      핵심 요소 수
 * @param matchedCount       그림에서 확인된 요소 수
 * @param elementMatchRatio  matchedCount / totalElements (0~1)
 * @param elementMatchScore  위 비율의 100점 환산
 * @param semanticSimilarity 일기와 그림 설명의 의미 유사도 0~1
 * @param semanticScore      위 유사도의 100점 환산
 * @param relevanceScore     최종 관련성 점수 0~100
 */
public record RelevanceAnalysisResponse(
        List<String> diaryElements,
        String imageDescription,
        List<String> matchedElements,
        Integer totalElements,
        Integer matchedCount,
        Double elementMatchRatio,
        Double elementMatchScore,
        Double semanticSimilarity,
        Double semanticScore,
        Double relevanceScore
) {
}
