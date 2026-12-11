package com.drawingdiary.backend.domain.ai;

import com.drawingdiary.backend.domain.ai.exception.AiFailureReason;
import com.drawingdiary.backend.domain.ai.exception.AiServerException;
import com.drawingdiary.backend.domain.ai.exception.FinalImageMissingException;
import com.drawingdiary.backend.domain.image.Image;
import com.drawingdiary.backend.domain.image.ImageFormats;
import com.drawingdiary.backend.domain.image.ImageService;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * 일기의 완성 이미지(final_img_url)를 AI 서버에 보낼 바이트로 가져온다. 점수 산정과 그림 분석
 * (무드·시각·관련성)이 같은 규칙으로 이미지를 읽도록 한곳에 둔다.
 */
@Component
@RequiredArgsConstructor
public class DiaryImageLoader {

    /**
     * 우리가 서빙하는 이미지 URL. 이 형태면 네트워크로 다시 받아오지 않고 DB에서 바로 꺼낸다
     * (자기 자신에게 HTTP 요청을 보내는 셈이라 느리고, 배포 환경에서는 자기 주소를 못 찾을 수도 있다).
     */
    private static final Pattern OWN_IMAGE_URL = Pattern.compile(".*/api/images/([0-9]+)/?$");

    private static final long MAX_DOWNLOAD_BYTES = 10L * 1024 * 1024;

    private final ImageService imageService;
    private final RestClient aiServerRestClient;

    /**
     * @param finalImgUrl 일기의 완성 이미지 URL. 비어 있으면 FinalImageMissingException(400)
     */
    public ImagePayload load(String finalImgUrl, Long diaryId) {
        if (finalImgUrl == null || finalImgUrl.isBlank()) {
            throw new FinalImageMissingException(diaryId);
        }

        Matcher matcher = OWN_IMAGE_URL.matcher(finalImgUrl);
        if (matcher.matches()) {
            Image image = imageService.find(Long.valueOf(matcher.group(1)));
            return new ImagePayload(image.getData(), image.getContentType(), filenameFor(image.getContentType()));
        }

        return downloadExternal(finalImgUrl, diaryId);
    }

    /**
     * 외부 URL에 올라간 완성 이미지. AI 서버용 RestClient를 재사용하는데, 타임아웃 성격이
     * 비슷하고(느린 외부 호출) 클라이언트를 하나 더 만들 이유가 없어서다. baseUrl이 걸려
     * 있지만 절대 URL을 넘기면 그대로 쓰인다.
     */
    private ImagePayload downloadExternal(String finalImgUrl, Long diaryId) {
        byte[] data;
        try {
            data = aiServerRestClient.get().uri(finalImgUrl).retrieve().body(byte[].class);
        } catch (ResourceAccessException e) {
            throw new AiServerException(AiFailureReason.UNAVAILABLE, "완성 이미지 다운로드 실패: " + finalImgUrl, e);
        } catch (RestClientException e) {
            throw new AiServerException(AiFailureReason.INVALID_RESPONSE, "완성 이미지 다운로드 실패: " + finalImgUrl, e);
        }

        if (data == null || data.length == 0) {
            throw new FinalImageMissingException(diaryId);
        }
        if (data.length > MAX_DOWNLOAD_BYTES) {
            throw new AiServerException(AiFailureReason.INVALID_RESPONSE,
                    "완성 이미지가 10MB를 넘습니다: " + finalImgUrl);
        }

        // 외부 서버의 Content-Type도 믿을 게 못 되므로 바이트로 판별한다.
        String contentType = ImageFormats.detect(data);
        if (contentType == null) {
            throw new AiServerException(AiFailureReason.INVALID_RESPONSE,
                    "완성 이미지가 png/jpeg/webp가 아닙니다: " + finalImgUrl);
        }

        return new ImagePayload(data, contentType, filenameFor(contentType));
    }

    /**
     * FastAPI의 UploadFile은 파일명이 있어야 파일 파트로 인식한다. 확장자는 Content-Type에 맞춘다.
     */
    private String filenameFor(String contentType) {
        return switch (contentType) {
            case "image/png" -> "diary.png";
            case "image/webp" -> "diary.webp";
            default -> "diary.jpg";
        };
    }

    public record ImagePayload(byte[] data, String contentType, String filename) {
    }
}
