package com.drawingdiary.backend.security;

import org.springframework.messaging.Message;
import org.springframework.messaging.simp.stomp.StompCommand;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.support.MessageBuilder;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.messaging.StompSubProtocolErrorHandler;

import java.nio.charset.StandardCharsets;

/**
 * 인터셉터가 연결·구독을 거부했을 때 클라이언트로 나가는 ERROR 프레임을 만든다.
 *
 * 기본 핸들러는 message 헤더에 "Failed to send message to ExecutorSubscribableChannel..." 같은
 * 내부 문구를 실어서 프론트가 사유를 구분할 수 없다. 거부 사유가 StompRejectedException이면
 * message 헤더에 코드(TOKEN_MISSING / TOKEN_EXPIRED / TOKEN_INVALID / FORBIDDEN)를, 본문에
 * 사람이 읽는 문구를 싣는다. 그 밖의 예외는 기본 동작을 따른다.
 */
@Component
public class StompErrorHandler extends StompSubProtocolErrorHandler {

    @Override
    public Message<byte[]> handleClientMessageProcessingError(Message<byte[]> clientMessage, Throwable ex) {
        StompRejectedException rejected = findRejection(ex);
        if (rejected == null) {
            return super.handleClientMessageProcessingError(clientMessage, ex);
        }

        AuthErrorCode code = rejected.getErrorCode();
        StompHeaderAccessor accessor = StompHeaderAccessor.create(StompCommand.ERROR);
        accessor.setMessage(code.name());
        accessor.setLeaveMutable(true);
        return MessageBuilder.createMessage(code.getMessage().getBytes(StandardCharsets.UTF_8),
                accessor.getMessageHeaders());
    }

    /** 채널이 인터셉터 예외를 MessageDeliveryException으로 감싸므로 원인 사슬을 따라간다. */
    private StompRejectedException findRejection(Throwable ex) {
        for (Throwable current = ex; current != null; current = current.getCause()) {
            if (current instanceof StompRejectedException rejected) {
                return rejected;
            }
            if (current.getCause() == current) {
                break;
            }
        }
        return null;
    }
}
