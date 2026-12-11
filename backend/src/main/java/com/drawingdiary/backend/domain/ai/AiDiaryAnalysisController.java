package com.drawingdiary.backend.domain.ai;

import com.drawingdiary.backend.domain.ai.dto.MoodAnalysisResponse;
import com.drawingdiary.backend.domain.ai.dto.RelevanceAnalysisResponse;
import com.drawingdiary.backend.domain.ai.dto.VisualAnalysisResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * 일기 그림 분석. 결과를 저장하지 않아 상태를 바꾸지 않지만 GET이 아니라 POST다 — 호출마다
 * AI 서버(관련성은 Gemini)를 부르는 경로라, 브라우저 프리페치나 링크 미리보기가 GET을 건드려
 * 비용이 나가는 일을 막는다. 점수 산정(POST .../ai-score)과도 형태를 맞춘다.
 */
@RestController
@RequestMapping("/api/diaries/{diaryId}")
@RequiredArgsConstructor
public class AiDiaryAnalysisController {

    private final AiDiaryAnalysisService aiDiaryAnalysisService;

    @PostMapping("/ai-mood")
    public ResponseEntity<MoodAnalysisResponse> mood(Authentication authentication, @PathVariable Long diaryId) {
        return ResponseEntity.ok(aiDiaryAnalysisService.analyzeMood(currentUserId(authentication), diaryId));
    }

    @PostMapping("/ai-visual")
    public ResponseEntity<VisualAnalysisResponse> visual(Authentication authentication, @PathVariable Long diaryId) {
        return ResponseEntity.ok(aiDiaryAnalysisService.analyzeVisual(currentUserId(authentication), diaryId));
    }

    @PostMapping("/ai-relevance")
    public ResponseEntity<RelevanceAnalysisResponse> relevance(Authentication authentication,
                                                               @PathVariable Long diaryId) {
        return ResponseEntity.ok(aiDiaryAnalysisService.evaluateRelevance(currentUserId(authentication), diaryId));
    }

    private Long currentUserId(Authentication authentication) {
        return (Long) authentication.getPrincipal();
    }
}
