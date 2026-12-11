package com.drawingdiary.backend.domain.ai;

import com.drawingdiary.backend.domain.ai.dto.MoodAnalysisResponse;
import com.drawingdiary.backend.domain.ai.dto.RelevanceAnalysisResponse;
import com.drawingdiary.backend.domain.ai.dto.VisualAnalysisResponse;
import com.drawingdiary.backend.domain.diary.Diary;
import com.drawingdiary.backend.domain.diary.DiaryCollaboratorRepository;
import com.drawingdiary.backend.domain.diary.DiaryService;
import com.drawingdiary.backend.domain.diary.exception.NotDiaryCollaboratorException;
import com.drawingdiary.backend.domain.image.exception.UnsupportedImageTypeException;
import lombok.RequiredArgsConstructor;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;

import java.util.Set;

/**
 * 일기의 완성 그림을 AI 서버에 보내 분석 결과를 받아온다(무드·시각 특성·관련성).
 *
 * <h4>저장하지 않는다</h4>
 * 결과를 그대로 돌려줄 뿐 DB에 남기지 않는다. 같은 일기를 다시 분석하면 AI 서버를 다시 부른다.
 * 무드·시각 분석은 OpenCV 계산이라 빠르고 공짜에 가깝지만, 관련성은 Gemini를 여러 번 부른다.
 *
 * <h4>권한</h4>
 * <ul>
 *   <li>무드·시각 — 일기를 볼 수 있는 사람이면 누구나(DiaryService.canRead와 같은 판정)</li>
 *   <li>관련성 — 협업자만. Gemini 비용이 드는 호출이라 점수 산정(ai-score)과 같은 기준으로 막는다</li>
 * </ul>
 *
 * 트랜잭션을 열지 않는다. AI 호출 동안 DB 커넥션을 붙들지 않으려는 것으로 AiDiaryScoreService와 같다.
 */
@Service
@RequiredArgsConstructor
public class AiDiaryAnalysisService {

    /** AI 서버의 /mood·/visual은 png·jpeg만 받는다(webp는 400). */
    private static final Set<String> OPENCV_TYPES = Set.of(MediaType.IMAGE_PNG_VALUE, MediaType.IMAGE_JPEG_VALUE);

    private final DiaryService diaryService;
    private final DiaryCollaboratorRepository diaryCollaboratorRepository;
    private final DiaryImageLoader diaryImageLoader;
    private final AiServerClient aiServerClient;

    public MoodAnalysisResponse analyzeMood(Long userId, Long diaryId) {
        DiaryImageLoader.ImagePayload image = loadOpenCvImage(userId, diaryId);
        return aiServerClient.analyzeMood(image.data(), image.contentType(), image.filename());
    }

    public VisualAnalysisResponse analyzeVisual(Long userId, Long diaryId) {
        DiaryImageLoader.ImagePayload image = loadOpenCvImage(userId, diaryId);
        return aiServerClient.analyzeVisual(image.data(), image.contentType(), image.filename());
    }

    public RelevanceAnalysisResponse evaluateRelevance(Long userId, Long diaryId) {
        Diary diary = diaryService.getReadableDiaryOrThrow(userId, diaryId);
        if (!diaryCollaboratorRepository.existsByDiaryIdAndUserId(diaryId, userId)) {
            throw new NotDiaryCollaboratorException(diaryId);
        }

        DiaryImageLoader.ImagePayload image = diaryImageLoader.load(diary.getFinalImgUrl(), diaryId);
        return aiServerClient.evaluateRelevance(diary.getContent(), image.data(), image.contentType(), image.filename());
    }

    /**
     * webp는 AI 서버까지 보내봐야 400이라 여기서 먼저 400으로 끊는다. 그대로 보내면 "AI 서버가 요청을
     * 거부했습니다"(502)가 나가서, 서버 장애처럼 보이게 된다.
     */
    private DiaryImageLoader.ImagePayload loadOpenCvImage(Long userId, Long diaryId) {
        Diary diary = diaryService.getReadableDiaryOrThrow(userId, diaryId);
        DiaryImageLoader.ImagePayload image = diaryImageLoader.load(diary.getFinalImgUrl(), diaryId);
        if (!OPENCV_TYPES.contains(image.contentType())) {
            throw new UnsupportedImageTypeException(image.contentType() + " (무드·시각 분석은 png, jpeg만 가능)");
        }
        return image;
    }
}
