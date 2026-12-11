package com.drawingdiary.backend.security;

import com.drawingdiary.backend.domain.room.RoomService;
import com.drawingdiary.backend.domain.room.exception.NotRoomMemberException;
import com.drawingdiary.backend.domain.room.exception.RoomNotFoundException;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.ExpiredJwtException;
import io.jsonwebtoken.JwtException;
import lombok.RequiredArgsConstructor;
import org.springframework.messaging.Message;
import org.springframework.messaging.MessageChannel;
import org.springframework.messaging.simp.stomp.StompCommand;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.support.ChannelInterceptor;
import org.springframework.messaging.support.MessageHeaderAccessor;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Component;

import java.security.Principal;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * STOMP 인바운드 프레임의 인증·인가.
 *
 * <h4>왜 핸드셰이크가 아니라 CONNECT에서 인증하나</h4>
 * 브라우저 WebSocket API는 핸드셰이크 요청에 Authorization 헤더를 붙일 수 없다. 그래서 /ws
 * 핸드셰이크는 열어두고(SecurityConfig), 토큰은 STOMP CONNECT 프레임의 native header로 받는다.
 *
 * <h4>여기서 예외를 던지면</h4>
 * 스프링이 클라이언트에 ERROR 프레임을 보내고 연결을 닫는다. 연결 거부, 구독 거부가 이 방식이다.
 * StompRejectedException으로 던지면 StompErrorHandler가 ERROR 프레임의 message 헤더에
 * 사유 코드(TOKEN_MISSING / TOKEN_EXPIRED / TOKEN_INVALID / FORBIDDEN)를 싣는다.
 */
@Component
@RequiredArgsConstructor
public class StompAuthChannelInterceptor implements ChannelInterceptor {

    private static final String AUTHORIZATION_HEADER = "Authorization";

    private static final String BEARER_PREFIX = "Bearer ";

    private static final Pattern ROOM_TOPIC = Pattern.compile("^/topic/rooms/([0-9]+)$");

    private final JwtTokenProvider jwtTokenProvider;

    private final RoomService roomService;

    @Override
    public Message<?> preSend(Message<?> message, MessageChannel channel) {
        StompHeaderAccessor accessor = MessageHeaderAccessor.getAccessor(message, StompHeaderAccessor.class);
        if (accessor == null || accessor.getCommand() == null) {
            return message;
        }

        if (StompCommand.CONNECT.equals(accessor.getCommand())) {
            accessor.setUser(authenticate(accessor.getFirstNativeHeader(AUTHORIZATION_HEADER)));
        } else if (StompCommand.SUBSCRIBE.equals(accessor.getCommand())) {
            authorizeSubscription(accessor);
        }

        return message;
    }

    /**
     * HTTP의 JwtAuthenticationFilter와 같은 검증(access 토큰 타입 + 서명 + 만료)을 거치고,
     * 같은 형태의 Authentication(principal = userId Long)을 심는다.
     */
    private Authentication authenticate(String authorization) {
        if (authorization == null || !authorization.startsWith(BEARER_PREFIX)) {
            throw new StompRejectedException(AuthErrorCode.TOKEN_MISSING);
        }

        try {
            Claims claims = jwtTokenProvider.parseClaims(
                    authorization.substring(BEARER_PREFIX.length()), JwtTokenProvider.TokenType.ACCESS);
            return new UsernamePasswordAuthenticationToken(Long.valueOf(claims.getSubject()), null, List.of());
        } catch (ExpiredJwtException e) {
            // REST와 같은 구분: 만료만 refresh로 회복 가능하다.
            throw new StompRejectedException(AuthErrorCode.TOKEN_EXPIRED);
        } catch (JwtException | IllegalArgumentException e) {
            // 위조·형식 오류·refresh 토큰 오용
            throw new StompRejectedException(AuthErrorCode.TOKEN_INVALID);
        }
    }

    /**
     * /topic/rooms/{roomId}만 구독할 수 있고, 그 방의 멤버여야 한다. 그 밖의 /topic 경로는
     * 쓰는 곳이 없으므로 막는다 — 열어두면 남의 방 주제를 우회 경로로 엿들을 여지가 생긴다.
     */
    private void authorizeSubscription(StompHeaderAccessor accessor) {
        Long userId = userIdOf(accessor.getUser());
        String destination = accessor.getDestination();

        Matcher matcher = destination == null ? null : ROOM_TOPIC.matcher(destination);
        if (matcher == null || !matcher.matches()) {
            throw new StompRejectedException(AuthErrorCode.FORBIDDEN);
        }

        // 없는 방과 비멤버를 같은 FORBIDDEN으로 낸다. 구분해주면 남의 방 번호가 존재하는지
        // 탐색하는 데 쓰일 수 있고, 프론트가 할 수 있는 일도 같다(구독 포기).
        try {
            roomService.requireRoomMember(userId, Long.valueOf(matcher.group(1)));
        } catch (RoomNotFoundException | NotRoomMemberException e) {
            throw new StompRejectedException(AuthErrorCode.FORBIDDEN);
        }
    }

    public static Long userIdOf(Principal principal) {
        if (principal instanceof Authentication authentication
                && authentication.getPrincipal() instanceof Long userId) {
            return userId;
        }
        throw new StompRejectedException(AuthErrorCode.TOKEN_MISSING);
    }
}
