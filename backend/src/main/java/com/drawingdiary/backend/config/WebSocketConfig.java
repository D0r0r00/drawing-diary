package com.drawingdiary.backend.config;

import com.drawingdiary.backend.security.StompAuthChannelInterceptor;
import com.drawingdiary.backend.security.StompErrorHandler;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Configuration;
import org.springframework.messaging.simp.config.ChannelRegistration;
import org.springframework.messaging.simp.config.MessageBrokerRegistry;
import org.springframework.web.socket.config.annotation.EnableWebSocketMessageBroker;
import org.springframework.web.socket.config.annotation.StompEndpointRegistry;
import org.springframework.web.socket.config.annotation.WebSocketMessageBrokerConfigurer;

/**
 * 실시간 협업 드로잉용 STOMP 설정. 서버는 획 메시지를 같은 방 구독자에게 <b>중계만</b> 한다.
 * 저장은 기존 PUT /api/rooms/{roomId}/canvas가 그대로 맡는다.
 *
 * <h4>⚠️ 단일 인스턴스 전용</h4>
 * SimpleBroker는 이 JVM의 메모리 안에서만 구독자를 관리한다. Railway 인스턴스가 하나일 때만
 * 올바르게 동작하고, 인스턴스를 둘 이상으로 늘리면 서로 다른 인스턴스에 붙은 사용자끼리는
 * 획이 전달되지 않는다. 스케일아웃할 때는 enableStompBrokerRelay로 외부 브로커
 * (RabbitMQ STOMP 플러그인 등)를 붙이거나 Redis pub/sub로 인스턴스 간 중계를 해야 한다.
 *
 * <h4>엔드포인트를 두 번 등록하는 이유</h4>
 * 같은 /ws에 순수 WebSocket과 SockJS를 함께 연다. 순수 WebSocket은 /ws 자체로 업그레이드되고
 * (네이티브 클라이언트, 모바일, 스모크 테스트), SockJS는 /ws/info·/ws/{server}/{session}/...
 * 하위 경로를 쓰므로(웹소켓이 막힌 환경의 브라우저) 두 매핑이 겹치지 않는다.
 * ws:// 와 wss:// 의 차이는 TLS를 Railway 프록시가 처리하므로 서버 설정과 무관하다.
 */
@Configuration
@EnableWebSocketMessageBroker
@RequiredArgsConstructor
public class WebSocketConfig implements WebSocketMessageBrokerConfigurer {

    public static final String ENDPOINT = "/ws";

    public static final String TOPIC_PREFIX = "/topic";

    public static final String APP_PREFIX = "/app";

    private final StompAuthChannelInterceptor stompAuthChannelInterceptor;
    private final StompErrorHandler stompErrorHandler;

    /**
     * 하드코딩하지 않고 app.websocket.allowed-origins(환경변수 WS_ALLOWED_ORIGINS)에서 읽는다.
     * 쉼표로 구분한 값이 배열로 들어온다.
     */
    @Value("${app.websocket.allowed-origins}")
    private String[] allowedOriginPatterns;

    @Override
    public void registerStompEndpoints(StompEndpointRegistry registry) {
        registry.addEndpoint(ENDPOINT)
                .setAllowedOriginPatterns(allowedOriginPatterns);
        registry.addEndpoint(ENDPOINT)
                .setAllowedOriginPatterns(allowedOriginPatterns)
                .withSockJS();
        // 거부 사유 코드를 ERROR 프레임 message 헤더에 싣는다(두 엔드포인트 공통).
        registry.setErrorHandler(stompErrorHandler);
    }

    @Override
    public void configureMessageBroker(MessageBrokerRegistry registry) {
        registry.enableSimpleBroker(TOPIC_PREFIX);
        registry.setApplicationDestinationPrefixes(APP_PREFIX);
    }

    @Override
    public void configureClientInboundChannel(ChannelRegistration registration) {
        registration.interceptors(stompAuthChannelInterceptor);
    }
}
