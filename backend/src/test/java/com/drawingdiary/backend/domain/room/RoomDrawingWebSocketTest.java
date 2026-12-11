package com.drawingdiary.backend.domain.room;

import com.drawingdiary.backend.domain.room.dto.StrokeMessage;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.messaging.converter.MappingJackson2MessageConverter;
import org.springframework.messaging.simp.stomp.StompCommand;
import org.springframework.messaging.simp.stomp.StompFrameHandler;
import org.springframework.messaging.simp.stomp.StompHeaders;
import org.springframework.messaging.simp.stomp.StompSession;
import org.springframework.messaging.simp.stomp.StompSessionHandlerAdapter;
import org.springframework.scheduling.concurrent.ThreadPoolTaskScheduler;
import org.springframework.web.socket.WebSocketHttpHeaders;
import org.springframework.web.socket.client.standard.StandardWebSocketClient;
import org.springframework.web.socket.messaging.WebSocketStompClient;

import java.lang.reflect.Type;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Date;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * 실시간 드로잉 WebSocket(STOMP) 통합 테스트.
 *
 * 목 객체 없이 실제 서버(RANDOM_PORT)를 띄우고, 실제 회원가입·로그인·방 생성 API로 사용자와 방을
 * 만든 뒤 WebSocketStompClient로 /ws에 연결한다. 로컬 개발 DB(PostgreSQL)와 Redis가 떠 있어야 한다.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class RoomDrawingWebSocketTest {

    private static final long RECEIVE_TIMEOUT_SECONDS = 3;

    /** "오지 않음"을 확인할 때 기다리는 시간. 정상 수신은 로컬에서 수십 ms 안에 끝난다. */
    private static final long SILENCE_MILLIS = 1500;

    /** 구독 직후 ERROR가 오는지 지켜보는 시간. 로컬에서 거부 ERROR는 수십 ms 안에 온다. */
    private static final long SUBSCRIBE_SETTLE_MILLIS = 700;

    @LocalServerPort
    private int port;

    @Autowired
    private TestRestTemplate rest;

    @Value("${jwt.secret}")
    private String jwtSecret;

    private WebSocketStompClient stompClient;
    private ThreadPoolTaskScheduler scheduler;
    private final List<StompSession> openSessions = new ArrayList<>();

    @BeforeEach
    void setUp() {
        scheduler = new ThreadPoolTaskScheduler();
        scheduler.initialize();
        stompClient = new WebSocketStompClient(new StandardWebSocketClient());
        stompClient.setMessageConverter(new MappingJackson2MessageConverter());
        // 구독 완료를 RECEIPT 프레임으로 확인하려면 스케줄러가 있어야 한다.
        stompClient.setTaskScheduler(scheduler);
    }

    @AfterEach
    void tearDown() {
        openSessions.forEach(session -> {
            // 거부 테스트에서는 서버가 ERROR 뒤에 연결을 닫는 중이라, isConnected가 true여도
            // DISCONNECT 전송이 실패할 수 있다. 정리 단계라 무시한다.
            try {
                if (session.isConnected()) {
                    session.disconnect();
                }
            } catch (RuntimeException ignored) {
                // 이미 닫힌 연결
            }
        });
        stompClient.stop();
        scheduler.shutdown();
    }

    // ───────────────────────────── 연결·인증 ─────────────────────────────

    @Nested
    @DisplayName("연결·인증")
    class Connect {

        @Test
        @DisplayName("토큰 없이 CONNECT → 거부")
        void noToken() {
            assertThat(tryConnect(null).connected()).isFalse();
        }

        @Test
        @DisplayName("만료된 토큰으로 CONNECT → 거부")
        void expiredToken() {
            Account a = newAccount();
            String expired = Jwts.builder()
                    .subject(String.valueOf(a.userId()))
                    .claim("type", "access")
                    .issuedAt(new Date(System.currentTimeMillis() - 7_200_000))
                    .expiration(new Date(System.currentTimeMillis() - 3_600_000))
                    .signWith(Keys.hmacShaKeyFor(jwtSecret.getBytes(StandardCharsets.UTF_8)))
                    .compact();

            assertThat(tryConnect(expired).connected()).isFalse();
        }

        @Test
        @DisplayName("다른 키로 서명한(위조) 토큰으로 CONNECT → 거부")
        void forgedToken() {
            Account a = newAccount();
            String forged = Jwts.builder()
                    .subject(String.valueOf(a.userId()))
                    .claim("type", "access")
                    .expiration(new Date(System.currentTimeMillis() + 3_600_000))
                    .signWith(Keys.hmacShaKeyFor("forged-secret-forged-secret-forged-secret!!".getBytes(StandardCharsets.UTF_8)))
                    .compact();

            assertThat(tryConnect(forged).connected()).isFalse();
        }

        @Test
        @DisplayName("refresh 토큰을 access 자리에 쓰면 CONNECT 거부")
        void refreshTokenRejected() {
            Account a = newAccount();
            assertThat(tryConnect(a.refreshToken()).connected()).isFalse();
        }

        @Test
        @DisplayName("유효한 토큰으로 CONNECT → 성공")
        void validToken() {
            Account a = newAccount();
            assertThat(tryConnect(a.accessToken()).connected()).isTrue();
        }
    }

    // ───────────────────────────── 구독 권한 ─────────────────────────────

    @Nested
    @DisplayName("구독 권한")
    class Subscribe {

        @Test
        @DisplayName("방 멤버가 /topic/rooms/{id} 구독 → 성공")
        void memberSubscribes() throws Exception {
            Account owner = newAccount();
            long roomId = createRoom(owner);
            Client client = connect(owner);

            Subscription subscription = client.subscribe(roomId);
            assertThat(subscription.accepted()).isTrue();

            // 구독이 실제로 살아 있는지: 자기 획을 보내면 같은 주제로 되돌아온다.
            client.send(roomId, stroke(null));
            assertThat(subscription.messages().poll(RECEIVE_TIMEOUT_SECONDS, TimeUnit.SECONDS)).isNotNull();
            assertThat(client.errors()).isEmpty();
        }

        @Test
        @DisplayName("비멤버가 같은 방 구독 → 거부")
        void outsiderSubscribes() {
            Account owner = newAccount();
            Account outsider = newAccount();
            long roomId = createRoom(owner);
            Client client = connect(outsider);

            assertThat(client.subscribe(roomId).accepted()).isFalse();
            assertThat(client.awaitError()).isTrue();
        }

        @Test
        @DisplayName("존재하지 않는 roomId 구독 → 거부")
        void missingRoom() {
            Client client = connect(newAccount());

            assertThat(client.subscribe(Long.MAX_VALUE / 2).accepted()).isFalse();
            assertThat(client.awaitError()).isTrue();
        }

        @Test
        @DisplayName("방 주제가 아닌 /topic 경로 구독 → 거부")
        void otherTopic() {
            Client client = connect(newAccount());

            assertThat(client.subscribeRaw("/topic/anything").accepted()).isFalse();
            assertThat(client.awaitError()).isTrue();
        }
    }

    // ───────────────────────────── 중계 동작 ─────────────────────────────

    @Nested
    @DisplayName("중계")
    class Relay {

        @Test
        @DisplayName("A가 발행한 획을 같은 방의 B가 3초 안에 받는다")
        void memberReceives() throws Exception {
            Account a = newAccount();
            Account b = newAccount();
            long roomId = createRoom(a, b);
            Client clientA = connect(a);
            Client clientB = connect(b);
            Subscription subB = clientB.subscribe(roomId);
            assertThat(subB.accepted()).isTrue();

            clientA.send(roomId, stroke(null));

            StrokeMessage received = subB.messages().poll(RECEIVE_TIMEOUT_SECONDS, TimeUnit.SECONDS);
            assertThat(received).isNotNull();
            assertThat(received.senderId()).isEqualTo(a.userId());
            assertThat(received.tool()).isEqualTo("pen");
            assertThat(received.color()).isEqualTo("#ff0000");
            assertThat(received.size()).isEqualTo(4.0);
            assertThat(received.opacity()).isEqualTo(0.8);
            assertThat(received.points()).isDeepEqualTo(new int[][]{{10, 20}, {30, 40}, {50, 60}});
        }

        @Test
        @DisplayName("다른 방의 구독자는 받지 않는다")
        void otherRoomDoesNotReceive() throws Exception {
            Account a = newAccount();
            Account c = newAccount();
            long roomA = createRoom(a);
            long roomC = createRoom(c);
            Client clientA = connect(a);
            Client clientC = connect(c);
            Subscription subC = clientC.subscribe(roomC);
            Subscription subA = clientA.subscribe(roomA);
            assertThat(subC.accepted()).isTrue();
            assertThat(subA.accepted()).isTrue();

            clientA.send(roomA, stroke(null));

            // 같은 방(A 자신)에는 도착했는지로 발행이 실제로 처리됐음을 확인한 뒤, 다른 방은 조용해야 한다.
            assertThat(subA.messages().poll(RECEIVE_TIMEOUT_SECONDS, TimeUnit.SECONDS)).isNotNull();
            assertThat(subC.messages().poll(SILENCE_MILLIS, TimeUnit.MILLISECONDS)).isNull();
        }

        @Test
        @DisplayName("3명 방에서 A가 보내면 B와 C 둘 다 받는다")
        void broadcastToAll() throws Exception {
            Account a = newAccount();
            Account b = newAccount();
            Account c = newAccount();
            long roomId = createRoom(a, b, c);
            Client clientA = connect(a);
            Subscription subB = connect(b).subscribe(roomId);
            Subscription subC = connect(c).subscribe(roomId);
            assertThat(subB.accepted()).isTrue();
            assertThat(subC.accepted()).isTrue();

            clientA.send(roomId, stroke(null));

            StrokeMessage atB = subB.messages().poll(RECEIVE_TIMEOUT_SECONDS, TimeUnit.SECONDS);
            StrokeMessage atC = subC.messages().poll(RECEIVE_TIMEOUT_SECONDS, TimeUnit.SECONDS);
            assertThat(atB).isNotNull();
            assertThat(atC).isNotNull();
            assertThat(atB.senderId()).isEqualTo(a.userId());
            assertThat(atC.senderId()).isEqualTo(a.userId());
        }
    }

    // ───────────────────────────── 보안 ─────────────────────────────

    @Nested
    @DisplayName("보안")
    class Security {

        @Test
        @DisplayName("senderId를 남의 id로 위조해도 브로드캐스트에는 실제 보낸 사람 id가 들어간다")
        void senderIdIsCorrected() throws Exception {
            Account a = newAccount();
            Account b = newAccount();
            long roomId = createRoom(a, b);
            Client clientA = connect(a);
            Subscription subB = connect(b).subscribe(roomId);
            assertThat(subB.accepted()).isTrue();

            clientA.send(roomId, stroke(b.userId()));   // B인 척 위조

            StrokeMessage received = subB.messages().poll(RECEIVE_TIMEOUT_SECONDS, TimeUnit.SECONDS);
            assertThat(received).isNotNull();
            assertThat(received.senderId()).isEqualTo(a.userId());
        }

        @Test
        @DisplayName("비멤버가 /app/rooms/{id}/stroke로 발행해도 전파되지 않는다")
        void outsiderCannotPublish() throws Exception {
            Account a = newAccount();
            Account b = newAccount();
            Account outsider = newAccount();
            long roomId = createRoom(a, b);
            Client clientA = connect(a);
            Client clientOutsider = connect(outsider);
            Subscription subB = connect(b).subscribe(roomId);
            assertThat(subB.accepted()).isTrue();

            clientOutsider.send(roomId, stroke(null));
            assertThat(subB.messages().poll(SILENCE_MILLIS, TimeUnit.MILLISECONDS)).isNull();

            // 대조군: 멤버가 보내면 같은 구독으로 실제 도착한다(B가 듣고 있었음을 증명).
            clientA.send(roomId, stroke(null));
            StrokeMessage fromMember = subB.messages().poll(RECEIVE_TIMEOUT_SECONDS, TimeUnit.SECONDS);
            assertThat(fromMember).isNotNull();
            assertThat(fromMember.senderId()).isEqualTo(a.userId());
            // 비멤버의 획이 늦게라도 섞여 들어오지 않았는지
            assertThat(subB.messages().poll(SILENCE_MILLIS, TimeUnit.MILLISECONDS)).isNull();
        }
    }

    // ───────────────────────────── 거부 사유 코드 ─────────────────────────────

    /**
     * ERROR 프레임의 message 헤더에 REST의 AuthErrorCode와 같은 값이 실려 오는지.
     * 본문에는 사람이 읽는 문구가 들어간다.
     */
    @Nested
    @DisplayName("거부 사유 코드 (ERROR 프레임 message 헤더)")
    class RejectionCode {

        @Test
        @DisplayName("토큰 없음 → TOKEN_MISSING")
        void missing() {
            assertThat(connectRejectionCode(null)).isEqualTo("TOKEN_MISSING");
        }

        @Test
        @DisplayName("Bearer 접두사 없는 Authorization → TOKEN_MISSING")
        void notBearer() {
            Account a = newAccount();
            StompHeaders headers = new StompHeaders();
            headers.add("Authorization", a.accessToken());   // "Bearer " 없이
            RecordingHandler handler = new RecordingHandler();
            stompClient.connectAsync(wsUrl(), new WebSocketHttpHeaders(), headers, handler)
                    .thenAccept(openSessions::add);
            assertThat(handler.awaitErrorCode()).isEqualTo("TOKEN_MISSING");
        }

        @Test
        @DisplayName("만료 토큰 → TOKEN_EXPIRED")
        void expired() {
            assertThat(connectRejectionCode(expiredToken(newAccount().userId()))).isEqualTo("TOKEN_EXPIRED");
        }

        @Test
        @DisplayName("위조 토큰 → TOKEN_INVALID")
        void forged() {
            assertThat(connectRejectionCode(forgedToken(newAccount().userId()))).isEqualTo("TOKEN_INVALID");
        }

        @Test
        @DisplayName("refresh 토큰을 access 자리에 → TOKEN_INVALID")
        void refreshAsAccess() {
            assertThat(connectRejectionCode(newAccount().refreshToken())).isEqualTo("TOKEN_INVALID");
        }

        @Test
        @DisplayName("비멤버 구독 → FORBIDDEN (본문은 사람이 읽는 문구)")
        void outsider() {
            Account owner = newAccount();
            long roomId = createRoom(owner);
            Client client = connect(newAccount());
            client.subscribe(roomId);

            assertThat(client.awaitErrorCode()).isEqualTo("FORBIDDEN");
            assertThat(client.errorBody()).isEqualTo("권한이 없습니다");
        }

        @Test
        @DisplayName("없는 방 구독 → FORBIDDEN")
        void missingRoom() {
            Client client = connect(newAccount());
            client.subscribe(Long.MAX_VALUE / 2);

            assertThat(client.awaitErrorCode()).isEqualTo("FORBIDDEN");
        }

        @Test
        @DisplayName("방 주제가 아닌 경로 구독 → FORBIDDEN")
        void otherTopic() {
            Client client = connect(newAccount());
            client.subscribeRaw("/topic/anything");

            assertThat(client.awaitErrorCode()).isEqualTo("FORBIDDEN");
        }

        @Test
        @DisplayName("정상 연결·구독에는 ERROR가 오지 않는다")
        void noErrorWhenAllowed() {
            Account owner = newAccount();
            long roomId = createRoom(owner);
            Client client = connect(owner);
            client.subscribe(roomId);

            assertThat(client.errors()).isEmpty();
        }
    }

    // ───────────────────────────── 헬퍼 ─────────────────────────────

    private record Account(long userId, String accessToken, String refreshToken) {
    }

    private record ConnectResult(boolean connected, StompSession session) {
    }

    private record Subscription(boolean accepted, BlockingQueue<StrokeMessage> messages) {
    }

    private StrokeMessage stroke(Long senderId) {
        return new StrokeMessage(senderId, "pen", "#ff0000", 4.0, 0.8, new int[][]{{10, 20}, {30, 40}, {50, 60}});
    }

    /** 실제 회원가입·로그인 API로 계정을 만든다. */
    private Account newAccount() {
        String suffix = UUID.randomUUID().toString().replace("-", "").substring(0, 12);
        String loginId = "ws" + suffix;
        Map<String, String> signup = Map.of("loginId", loginId, "password", "password123", "nickname", "ws" + suffix);
        ResponseEntity<Map> signupRes = rest.postForEntity(url("/api/auth/signup"), json(signup, null), Map.class);
        assertThat(signupRes.getStatusCode()).isEqualTo(HttpStatus.CREATED);

        ResponseEntity<Map> loginRes = rest.postForEntity(url("/api/auth/login"),
                json(Map.of("loginId", loginId, "password", "password123"), null), Map.class);
        assertThat(loginRes.getStatusCode()).isEqualTo(HttpStatus.OK);
        Map<?, ?> body = loginRes.getBody();
        return new Account(((Number) body.get("userId")).longValue(),
                (String) body.get("accessToken"), (String) body.get("refreshToken"));
    }

    /** owner가 방을 만들고 나머지를 초대·참여시킨다. 전부 실제 REST API. */
    private long createRoom(Account owner, Account... members) {
        ResponseEntity<Map> created = rest.exchange(url("/api/rooms"), HttpMethod.POST,
                json(null, owner.accessToken()), Map.class);
        assertThat(created.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        long roomId = ((Number) created.getBody().get("roomId")).longValue();

        if (members.length > 0) {
            List<Long> ids = java.util.Arrays.stream(members).map(Account::userId).toList();
            ResponseEntity<Void> invited = rest.exchange(url("/api/rooms/" + roomId + "/invite"), HttpMethod.POST,
                    json(Map.of("invitedUserIds", ids), owner.accessToken()), Void.class);
            assertThat(invited.getStatusCode()).isEqualTo(HttpStatus.OK);
            for (Account member : members) {
                ResponseEntity<Void> joined = rest.exchange(url("/api/rooms/" + roomId + "/join"), HttpMethod.POST,
                        json(null, member.accessToken()), Void.class);
                assertThat(joined.getStatusCode()).isEqualTo(HttpStatus.OK);
            }
        }
        return roomId;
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

    private String wsUrl() {
        return "ws://localhost:" + port + "/ws";
    }

    /**
     * CONNECT를 시도하고 결과만 돌려준다. 거부되면 서버가 ERROR 프레임을 보내고 연결을 닫으므로
     * future가 예외로 끝나거나, 끝나더라도 곧 연결이 끊긴다.
     */
    private ConnectResult tryConnect(String token) {
        StompHeaders connectHeaders = new StompHeaders();
        if (token != null) {
            connectHeaders.add("Authorization", "Bearer " + token);
        }
        RecordingHandler handler = new RecordingHandler();
        CompletableFuture<StompSession> future =
                stompClient.connectAsync(wsUrl(), new WebSocketHttpHeaders(), connectHeaders, handler);
        try {
            StompSession session = future.get(5, TimeUnit.SECONDS);
            openSessions.add(session);
            // CONNECTED 직후 ERROR가 오는 경우까지 걸러내려고 잠깐 기다렸다가 상태를 본다.
            Thread.sleep(300);
            return new ConnectResult(session.isConnected() && handler.errors.isEmpty(), session);
        } catch (Exception e) {
            return new ConnectResult(false, null);
        }
    }

    /** CONNECT를 시도해 거부 ERROR 프레임의 message 헤더를 돌려준다. 거부되지 않으면 null. */
    private String connectRejectionCode(String token) {
        StompHeaders connectHeaders = new StompHeaders();
        if (token != null) {
            connectHeaders.add("Authorization", "Bearer " + token);
        }
        RecordingHandler handler = new RecordingHandler();
        stompClient.connectAsync(wsUrl(), new WebSocketHttpHeaders(), connectHeaders, handler)
                .thenAccept(openSessions::add);
        return handler.awaitErrorCode();
    }

    private String expiredToken(long userId) {
        return Jwts.builder()
                .subject(String.valueOf(userId))
                .claim("type", "access")
                .issuedAt(new Date(System.currentTimeMillis() - 7_200_000))
                .expiration(new Date(System.currentTimeMillis() - 3_600_000))
                .signWith(Keys.hmacShaKeyFor(jwtSecret.getBytes(StandardCharsets.UTF_8)))
                .compact();
    }

    private String forgedToken(long userId) {
        return Jwts.builder()
                .subject(String.valueOf(userId))
                .claim("type", "access")
                .expiration(new Date(System.currentTimeMillis() + 3_600_000))
                .signWith(Keys.hmacShaKeyFor("forged-secret-forged-secret-forged-secret!!".getBytes(StandardCharsets.UTF_8)))
                .compact();
    }

    private Client connect(Account account) {
        StompHeaders connectHeaders = new StompHeaders();
        connectHeaders.add("Authorization", "Bearer " + account.accessToken());
        RecordingHandler handler = new RecordingHandler();
        try {
            StompSession session = stompClient
                    .connectAsync(wsUrl(), new WebSocketHttpHeaders(), connectHeaders, handler)
                    .get(5, TimeUnit.SECONDS);
            openSessions.add(session);
            return new Client(session, handler);
        } catch (Exception e) {
            throw new AssertionError("유효한 토큰인데 연결 실패", e);
        }
    }

    private static final class Client {
        private final StompSession session;
        private final RecordingHandler handler;

        private Client(StompSession session, RecordingHandler handler) {
            this.session = session;
            this.handler = handler;
        }

        Subscription subscribe(long roomId) {
            return subscribeRaw("/topic/rooms/" + roomId);
        }

        /**
         * 구독 후 ERROR 없이 잠시 지나면 수락된 것으로 본다. SimpleBroker는 SUBSCRIBE에 RECEIPT를
         * 돌려주지 않아(RECEIPT는 외부 브로커 릴레이에서만 지원) 확인 응답을 기다릴 수 없다.
         * 거부되면 서버가 ERROR 프레임을 보내고 연결을 닫으므로 이 대기 안에 errorLatch가 열린다.
         * 이 대기는 다른 연결에서 바로 이어 보내는 SEND보다 SUBSCRIBE가 먼저 처리되게 하는 역할도 한다.
         */
        Subscription subscribeRaw(String destination) {
            BlockingQueue<StrokeMessage> queue = new LinkedBlockingQueue<>();
            session.subscribe(destination, new StompFrameHandler() {
                @Override
                public Type getPayloadType(StompHeaders headers) {
                    return StrokeMessage.class;
                }

                @Override
                public void handleFrame(StompHeaders headers, Object payload) {
                    queue.add((StrokeMessage) payload);
                }
            });
            boolean rejected;
            try {
                rejected = handler.errorLatch.await(SUBSCRIBE_SETTLE_MILLIS, TimeUnit.MILLISECONDS);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                rejected = true;
            }
            return new Subscription(!rejected && session.isConnected(), queue);
        }

        void send(long roomId, StrokeMessage stroke) {
            session.send("/app/rooms/" + roomId + "/stroke", stroke);
        }

        List<String> errors() {
            return handler.errors;
        }

        String awaitErrorCode() {
            return handler.awaitErrorCode();
        }

        String errorBody() {
            return handler.errorBody;
        }

        boolean awaitError() {
            try {
                return handler.errorLatch.await(RECEIVE_TIMEOUT_SECONDS, TimeUnit.SECONDS);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                return false;
            }
        }
    }

    /** ERROR 프레임과 전송 오류(연결 끊김)를 기록한다. */
    private static final class RecordingHandler extends StompSessionHandlerAdapter {
        private final List<String> errors = new java.util.concurrent.CopyOnWriteArrayList<>();
        private final CountDownLatch errorLatch = new CountDownLatch(1);
        private final CountDownLatch errorFrameLatch = new CountDownLatch(1);
        private volatile String errorCode;
        private volatile String errorBody;

        @Override
        public Type getPayloadType(StompHeaders headers) {
            return byte[].class;
        }

        /** 세션 핸들러로 오는 프레임은 ERROR뿐이다(MESSAGE는 구독별 핸들러로 간다). */
        @Override
        public void handleFrame(StompHeaders headers, Object payload) {
            errorCode = headers.getFirst("message");
            errorBody = payload instanceof byte[] bytes ? new String(bytes, StandardCharsets.UTF_8) : null;
            errors.add("ERROR " + errorCode);
            errorFrameLatch.countDown();
            errorLatch.countDown();
        }

        /** ERROR 프레임을 기다려 message 헤더(사유 코드)를 돌려준다. 오지 않으면 null. */
        String awaitErrorCode() {
            try {
                return errorFrameLatch.await(RECEIVE_TIMEOUT_SECONDS, TimeUnit.SECONDS) ? errorCode : null;
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                return null;
            }
        }

        @Override
        public void handleException(StompSession session, StompCommand command, StompHeaders headers,
                                    byte[] payload, Throwable exception) {
            errors.add("exception " + exception.getMessage());
            errorLatch.countDown();
        }

        @Override
        public void handleTransportError(StompSession session, Throwable exception) {
            errors.add("transport " + exception.getMessage());
            errorLatch.countDown();
        }
    }
}
