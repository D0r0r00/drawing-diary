package com.drawingdiary.backend.domain.ai;

import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;

import java.io.IOException;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * 일기 그림 분석(무드·시각·관련성) 통합 테스트.
 *
 * 백엔드는 실제로 띄우고(RANDOM_PORT, 로컬 PostgreSQL·Redis 필요), AI 서버 자리에는 테스트 안에서
 * 띄운 가짜 HTTP 서버를 꽂는다. 실제 AI 서버를 쓰면 느리고 Gemini 비용이 들며 결과가 매번 달라
 * 검증할 수 없다. 대신 가짜 서버가 받은 요청을 기록해서, 백엔드가 AI 서버 계약(경로·파트 이름·
 * 파일명·Content-Type)을 지키는지 확인한다.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class AiDiaryAnalysisTest {

    private static final HttpServer FAKE_AI;
    private static final Map<String, String> RESPONSES = new ConcurrentHashMap<>();
    private static final List<Recorded> REQUESTS = new CopyOnWriteArrayList<>();

    private static final byte[] PNG = Base64.getDecoder().decode(
            "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==");

    /** RIFF....WEBPVP8L 헤더를 가진 최소 webp. 형식 판별(ImageFormats)만 통과하면 된다. */
    private static final byte[] WEBP = new byte[]{
            'R', 'I', 'F', 'F', 20, 0, 0, 0, 'W', 'E', 'B', 'P', 'V', 'P', '8', 'L',
            8, 0, 0, 0, 0x2f, 0, 0, 0, 0, (byte) 0x88, (byte) 0x88, 8};

    private static final String MOOD_JSON = """
            {"brightness":0.81,"saturation":0.42,"achromaticRatio":0.1,"pleasureIndex":0.6513,
             "dominantColors":[{"hex":"#E02020","ratio":0.5},{"hex":"#2060E0","ratio":0.3}]}""";

    private static final String VISUAL_JSON = """
            {"colorRatio":0.7,"colorEntropy":0.55,"colorConcentration":null,"canvasUsage":0.8,
             "pixelCoverage":0.35,"centerX":0.5,"centerY":0.45,
             "spatialDistribution":[[0.1,0.2,0.3],[0.4,0.5,0.6],[0.7,0.8,0.9]]}""";

    private static final String RELEVANCE_JSON = """
            {"diaryElements":["공원","노을"],"imageDescription":"공원 벤치에서 노을을 보는 사람",
             "matchedElements":["공원"],"totalElements":2,"matchedCount":1,"elementMatchRatio":0.5,
             "elementMatchScore":50.0,"semanticSimilarity":0.8,"semanticScore":80.0,"relevanceScore":62.5}""";

    private static final String SCORE_JSON = """
            {"relevanceScore":80,"colorScore":70,"feedback":"좋아요"}""";

    static {
        try {
            FAKE_AI = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        } catch (IOException e) {
            throw new IllegalStateException(e);
        }
        FAKE_AI.createContext("/", exchange -> {
            byte[] body = exchange.getRequestBody().readAllBytes();
            String path = exchange.getRequestURI().getPath();
            REQUESTS.add(new Recorded(path, exchange.getRequestHeaders().getFirst("Content-Type"),
                    new String(body, StandardCharsets.UTF_8)));
            String json = RESPONSES.getOrDefault(path, "{\"detail\":\"not found\"}");
            byte[] out = json.getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().add("Content-Type", "application/json");
            exchange.sendResponseHeaders(RESPONSES.containsKey(path) ? 200 : 404, out.length);
            try (OutputStream os = exchange.getResponseBody()) {
                os.write(out);
            }
        });
        FAKE_AI.start();
    }

    @DynamicPropertySource
    static void aiServer(DynamicPropertyRegistry registry) {
        registry.add("ai.server.url", () -> "http://127.0.0.1:" + FAKE_AI.getAddress().getPort());
    }

    @AfterAll
    static void stopFakeAi() {
        FAKE_AI.stop(0);
    }

    @LocalServerPort
    private int port;

    @Autowired
    private TestRestTemplate rest;

    @BeforeEach
    void resetFake() {
        REQUESTS.clear();
        RESPONSES.clear();
        RESPONSES.put("/api/ai/mood", MOOD_JSON);
        RESPONSES.put("/api/ai/visual", VISUAL_JSON);
        RESPONSES.put("/api/ai/relevance", RELEVANCE_JSON);
        RESPONSES.put("/api/ai/score", SCORE_JSON);
    }

    // ───────────────────────────── 정상 동작 + AI 서버 계약 ─────────────────────────────

    @Test
    @DisplayName("무드: AI 결과를 그대로 돌려주고, AI에는 file 파트로 png를 보낸다")
    void mood() {
        Account owner = newAccount();
        long diaryId = publish(owner, uploadImage(owner, PNG, "image/png"), "PUBLIC");

        ResponseEntity<Map> res = post("/api/diaries/" + diaryId + "/ai-mood", owner);

        assertThat(res.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(res.getBody()).containsEntry("pleasureIndex", 0.6513).containsEntry("brightness", 0.81);
        assertThat((List<?>) res.getBody().get("dominantColors")).hasSize(2);

        Recorded sent = onlyRequest("/api/ai/mood");
        assertThat(sent.contentType()).startsWith("multipart/form-data");
        assertThat(sent.body()).contains("name=\"file\"").contains("filename=\"diary.png\"")
                .contains("Content-Type: image/png");
    }

    @Test
    @DisplayName("시각 분석: colorConcentration null과 3×3 분포까지 그대로 전달")
    void visual() {
        Account owner = newAccount();
        long diaryId = publish(owner, uploadImage(owner, PNG, "image/png"), "PUBLIC");

        ResponseEntity<Map> res = post("/api/diaries/" + diaryId + "/ai-visual", owner);

        assertThat(res.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(res.getBody()).containsEntry("colorRatio", 0.7).containsEntry("colorConcentration", null);
        assertThat((List<?>) res.getBody().get("spatialDistribution")).hasSize(3);
        assertThat(onlyRequest("/api/ai/visual").body()).contains("name=\"file\"");
    }

    @Test
    @DisplayName("관련성: 일기 본문을 text 파트로, 그림을 image 파트로 보낸다")
    void relevance() {
        Account owner = newAccount();
        long diaryId = publish(owner, uploadImage(owner, PNG, "image/png"), "PUBLIC");

        ResponseEntity<Map> res = post("/api/diaries/" + diaryId + "/ai-relevance", owner);

        assertThat(res.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(res.getBody()).containsEntry("relevanceScore", 62.5).containsEntry("matchedCount", 1);
        Recorded sent = onlyRequest("/api/ai/relevance");
        assertThat(sent.body()).contains("name=\"text\"").contains("공원에서 노을을 봤다")
                .contains("name=\"image\"").contains("filename=\"diary.png\"");
    }

    // ───────────────────────────── 권한 ─────────────────────────────

    @Test
    @DisplayName("PUBLIC 일기: 협업자가 아니어도 무드·시각은 200, 관련성은 403")
    void nonCollaboratorOnPublicDiary() {
        Account owner = newAccount();
        Account other = newAccount();
        long diaryId = publish(owner, uploadImage(owner, PNG, "image/png"), "PUBLIC");

        assertThat(post("/api/diaries/" + diaryId + "/ai-mood", other).getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(post("/api/diaries/" + diaryId + "/ai-visual", other).getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(post("/api/diaries/" + diaryId + "/ai-relevance", other).getStatusCode())
                .isEqualTo(HttpStatus.FORBIDDEN);
        assertThat(REQUESTS).noneMatch(r -> r.path().equals("/api/ai/relevance"));
    }

    @Test
    @DisplayName("볼 수 없는 PRIVATE 일기 → 세 경로 모두 403, AI는 호출되지 않음")
    void privateDiaryForOutsider() {
        Account owner = newAccount();
        Account outsider = newAccount();
        long diaryId = publish(owner, uploadImage(owner, PNG, "image/png"), "PRIVATE");

        for (String path : List.of("ai-mood", "ai-visual", "ai-relevance")) {
            assertThat(post("/api/diaries/" + diaryId + "/" + path, outsider).getStatusCode())
                    .as(path).isEqualTo(HttpStatus.FORBIDDEN);
        }
        assertThat(REQUESTS).isEmpty();
    }

    @Test
    @DisplayName("없는 일기 → 404")
    void missingDiary() {
        Account owner = newAccount();
        for (String path : List.of("ai-mood", "ai-visual", "ai-relevance")) {
            assertThat(post("/api/diaries/999999999/" + path, owner).getStatusCode())
                    .as(path).isEqualTo(HttpStatus.NOT_FOUND);
        }
    }

    @Test
    @DisplayName("미인증 → 401")
    void unauthenticated() {
        ResponseEntity<Map> res = rest.exchange(url("/api/diaries/1/ai-mood"), HttpMethod.POST,
                new HttpEntity<>(null, new HttpHeaders()), Map.class);
        assertThat(res.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
    }

    // ───────────────────────────── 입력·응답 검증 ─────────────────────────────

    @Test
    @DisplayName("완성 이미지 없는 일기 → 400")
    void noFinalImage() {
        Account owner = newAccount();
        long diaryId = publish(owner, null, "PUBLIC");

        for (String path : List.of("ai-mood", "ai-visual", "ai-relevance")) {
            assertThat(post("/api/diaries/" + diaryId + "/" + path, owner).getStatusCode())
                    .as(path).isEqualTo(HttpStatus.BAD_REQUEST);
        }
        assertThat(REQUESTS).isEmpty();
    }

    @Test
    @DisplayName("webp 그림 → 무드·시각은 AI에 보내기 전에 400, 관련성은 webp도 지원해 그대로 전달")
    void webpImage() {
        Account owner = newAccount();
        long diaryId = publish(owner, uploadImage(owner, WEBP, "image/webp"), "PUBLIC");

        assertThat(post("/api/diaries/" + diaryId + "/ai-mood", owner).getStatusCode())
                .isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(post("/api/diaries/" + diaryId + "/ai-visual", owner).getStatusCode())
                .isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(REQUESTS).isEmpty();

        assertThat(post("/api/diaries/" + diaryId + "/ai-relevance", owner).getStatusCode())
                .isEqualTo(HttpStatus.OK);
        assertThat(onlyRequest("/api/ai/relevance").body()).contains("Content-Type: image/webp");
    }

    @Test
    @DisplayName("AI가 200인데 필수 필드가 빠지면 → 502 (빈 값이 정상 결과처럼 나가지 않음)")
    void malformedAiResponse() {
        Account owner = newAccount();
        long diaryId = publish(owner, uploadImage(owner, PNG, "image/png"), "PUBLIC");
        RESPONSES.put("/api/ai/mood", "{\"unexpected\":true}");
        RESPONSES.put("/api/ai/visual", "{\"colorRatio\":0.5}");
        RESPONSES.put("/api/ai/relevance", "{\"relevanceScore\":150,\"diaryElements\":[],\"matchedElements\":[]}");

        for (String path : List.of("ai-mood", "ai-visual", "ai-relevance")) {
            ResponseEntity<Map> res = post("/api/diaries/" + diaryId + "/" + path, owner);
            assertThat(res.getStatusCode()).as(path).isEqualTo(HttpStatus.BAD_GATEWAY);
            assertThat((String) res.getBody().get("message")).as(path).contains("응답 형식");
        }
    }

    @Test
    @DisplayName("회귀: 이미지 로딩을 공용 컴포넌트로 옮긴 뒤에도 AI 점수 자동 산정이 동작")
    void aiScoreStillWorks() {
        Account owner = newAccount();
        long diaryId = publish(owner, uploadImage(owner, PNG, "image/png"), "PUBLIC");

        ResponseEntity<Map> res = post("/api/diaries/" + diaryId + "/ai-score", owner);

        assertThat(res.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(res.getBody()).containsEntry("totalScore", 61).containsEntry("feedback", "좋아요");
        assertThat(onlyRequest("/api/ai/score").body()).contains("name=\"image\"").contains("name=\"text\"");
    }

    // ───────────────────────────── 헬퍼 ─────────────────────────────

    private record Account(long userId, String accessToken) {
    }

    private record Recorded(String path, String contentType, String body) {
    }

    private Recorded onlyRequest(String path) {
        List<Recorded> matched = REQUESTS.stream().filter(r -> r.path().equals(path)).toList();
        assertThat(matched).as("AI 서버가 받은 %s 요청", path).hasSize(1);
        return matched.get(0);
    }

    private Account newAccount() {
        String loginId = "ai" + UUID.randomUUID().toString().replace("-", "").substring(0, 12);
        ResponseEntity<Map> signup = rest.postForEntity(url("/api/auth/signup"),
                json(Map.of("loginId", loginId, "password", "password123", "nickname", loginId), null), Map.class);
        assertThat(signup.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        ResponseEntity<Map> login = rest.postForEntity(url("/api/auth/login"),
                json(Map.of("loginId", loginId, "password", "password123"), null), Map.class);
        return new Account(((Number) login.getBody().get("userId")).longValue(),
                (String) login.getBody().get("accessToken"));
    }

    /** 실제 업로드 API로 그림을 올리고 URL을 받는다. */
    private String uploadImage(Account account, byte[] data, String contentType) {
        HttpHeaders partHeaders = new HttpHeaders();
        partHeaders.setContentType(MediaType.parseMediaType(contentType));
        ByteArrayResource file = new ByteArrayResource(data) {
            @Override
            public String getFilename() {
                return "drawing";
            }
        };
        MultiValueMap<String, Object> body = new LinkedMultiValueMap<>();
        body.add("file", new HttpEntity<>(file, partHeaders));
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.MULTIPART_FORM_DATA);
        headers.setBearerAuth(account.accessToken());
        ResponseEntity<Map> res = rest.postForEntity(url("/api/images"), new HttpEntity<>(body, headers), Map.class);
        assertThat(res.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        return (String) res.getBody().get("url");
    }

    /** 방을 만들고 바로 발행해 일기를 만든다. finalImg가 null이면 그림 없는 일기. */
    private long publish(Account owner, String finalImg, String visibility) {
        ResponseEntity<Map> room = rest.exchange(url("/api/rooms"), HttpMethod.POST, json(null, owner.accessToken()),
                Map.class);
        long roomId = ((Number) room.getBody().get("roomId")).longValue();

        Map<String, Object> submit = new java.util.HashMap<>();
        submit.put("title", "분석 테스트");
        submit.put("content", "공원에서 노을을 봤다");
        submit.put("visibility", visibility);
        if (finalImg != null) {
            submit.put("finalImg", finalImg);
        }
        ResponseEntity<Map> res = rest.exchange(url("/api/rooms/" + roomId + "/submit"), HttpMethod.POST,
                json(submit, owner.accessToken()), Map.class);
        assertThat(res.getStatusCode()).isEqualTo(HttpStatus.OK);
        return ((Number) res.getBody().get("diaryId")).longValue();
    }

    private ResponseEntity<Map> post(String path, Account account) {
        return rest.exchange(url(path), HttpMethod.POST, json(null, account.accessToken()), Map.class);
    }

    private HttpEntity<Object> json(Object body, String token) {
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        if (token != null) {
            headers.setBearerAuth(token);
        }
        return new HttpEntity<>(body, headers);
    }

    private String url(String path) {
        return "http://localhost:" + port + path;
    }
}
