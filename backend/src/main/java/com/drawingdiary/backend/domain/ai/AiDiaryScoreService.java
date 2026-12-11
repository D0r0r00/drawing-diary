package com.drawingdiary.backend.domain.ai;

import com.drawingdiary.backend.domain.aiscore.AiScoreService;
import com.drawingdiary.backend.domain.aiscore.dto.AiScoreResponse;
import com.drawingdiary.backend.domain.aiscore.dto.AiScoreSaveRequest;
import com.drawingdiary.backend.domain.diary.Diary;
import com.drawingdiary.backend.domain.diary.DiaryRepository;
import com.drawingdiary.backend.domain.diary.DiaryCollaboratorRepository;
import com.drawingdiary.backend.domain.diary.exception.DiaryNotFoundException;
import com.drawingdiary.backend.domain.diary.exception.NotDiaryCollaboratorException;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

/**
 * 일기의 완성 이미지를 AI 서버에 보내 점수를 받아오고, 저장은 기존 AiScoreService에 맡긴다.
 * 점수 공식(likeScore·totalScore)이 한 곳에만 있어야 수동 저장과 자동 산정이 어긋나지 않는다.
 */
@Service
@RequiredArgsConstructor
public class AiDiaryScoreService {

    private final DiaryRepository diaryRepository;
    private final DiaryCollaboratorRepository diaryCollaboratorRepository;
    private final AiServerClient aiServerClient;
    private final AiScoreService aiScoreService;
    private final DiaryImageLoader diaryImageLoader;

    /**
     * 트랜잭션을 열지 않는다. AI 호출이 수십 초 걸릴 수 있어서, 그동안 DB 커넥션을 붙들고
     * 있으면 커넥션 풀이 금방 마른다. 일기 조회·이미지 로딩·점수 저장은 각각 자기 트랜잭션에서
     * 짧게 끝난다.
     */
    public AiScoreResponse score(Long userId, Long diaryId) {
        DiarySnapshot snapshot = loadDiary(userId, diaryId);

        DiaryImageLoader.ImagePayload image = diaryImageLoader.load(snapshot.finalImgUrl(), diaryId);

        AiScoreResult result = aiServerClient.scoreDiary(
                snapshot.content(), image.data(), image.contentType(), image.filename());

        // 응답 검증(필드 누락·범위)은 AiServerClient가 저장 전에 끝낸다.
        // 평가 코멘트도 같이 넘겨 한 트랜잭션에서 저장한다 — 점수만 남고 코멘트가 빠지는
        // 중간 상태가 없어야 응답의 feedback이 방금 저장한 값과 항상 일치한다.
        return aiScoreService.save(userId, diaryId,
                new AiScoreSaveRequest(result.relevanceScore(), result.colorScore()),
                result.feedback());
    }

    /**
     * 여기에 @Transactional을 붙이지 않는다. 같은 클래스 안에서 부르면 프록시를 타지 않아
     * 어차피 적용되지 않고, 리포지토리 호출이 각자 짧은 트랜잭션으로 끝나 필요도 없다.
     * 뒤이어 수십 초짜리 AI 호출이 오기 때문에 여기서 트랜잭션을 여는 건 오히려 해롭다.
     */
    private DiarySnapshot loadDiary(Long userId, Long diaryId) {
        Diary diary = diaryRepository.findById(diaryId)
                .orElseThrow(() -> new DiaryNotFoundException(diaryId));

        // 점수는 일기에 남는 기록이라, 볼 수만 있는 사람이 아니라 협업자만 매길 수 있다.
        if (!diaryCollaboratorRepository.existsByDiaryIdAndUserId(diaryId, userId)) {
            throw new NotDiaryCollaboratorException(diaryId);
        }

        // 완성 이미지가 비었는지는 DiaryImageLoader가 확인한다(400).
        return new DiarySnapshot(diary.getContent(), diary.getFinalImgUrl());
    }

    private record DiarySnapshot(String content, String finalImgUrl) {
    }
}
