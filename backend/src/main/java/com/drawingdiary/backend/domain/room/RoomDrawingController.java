package com.drawingdiary.backend.domain.room;

import com.drawingdiary.backend.domain.room.dto.StrokeMessage;
import com.drawingdiary.backend.security.StompAuthChannelInterceptor;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.messaging.handler.annotation.DestinationVariable;
import org.springframework.messaging.handler.annotation.MessageExceptionHandler;
import org.springframework.messaging.handler.annotation.MessageMapping;
import org.springframework.messaging.handler.annotation.Payload;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Controller;

import java.security.Principal;

/**
 * 실시간 협업 드로잉의 획 중계. 받은 획을 같은 방 구독자(/topic/rooms/{roomId})에게 그대로
 * 브로드캐스트할 뿐, 저장·순서 보장·충돌 해결은 하지 않는다. 그림의 영속화는 기존
 * PUT /api/rooms/{roomId}/canvas가 맡는다.
 *
 * 보낸 사람도 같은 주제를 구독하고 있으면 자기 획을 되돌려 받는다. 클라이언트는 senderId가
 * 자신이면 무시하면 된다.
 */
@Slf4j
@Controller
@RequiredArgsConstructor
public class RoomDrawingController {

    private final RoomService roomService;
    private final SimpMessagingTemplate messagingTemplate;

    @MessageMapping("/rooms/{roomId}/stroke")
    public void relayStroke(
            @DestinationVariable Long roomId,
            @Payload StrokeMessage stroke,
            Principal principal
    ) {
        Long senderId = StompAuthChannelInterceptor.userIdOf(principal);

        // 구독 때 멤버였어도 발행 시점에 다시 확인한다. 구독 없이 바로 발행할 수도 있고,
        // 그 사이 방을 나갔을 수도 있다.
        roomService.requireRoomMember(senderId, roomId);

        // 클라이언트가 보낸 senderId는 믿지 않는다 — 남의 id로 위조해 보내도 여기서 교정된다.
        messagingTemplate.convertAndSend("/topic/rooms/" + roomId, stroke.withSenderId(senderId));
    }

    /**
     * 비멤버 발행, 잘못된 페이로드 등. 아무에게도 전파하지 않고 서버 로그만 남긴다.
     * 연결을 끊지 않는 이유: 한 번의 잘못된 발행 때문에 그 사용자의 다른 방 구독까지 잃게 할
     * 필요는 없다.
     */
    @MessageExceptionHandler
    public void handleRelayFailure(Exception e) {
        log.warn("획 중계 거부: {}", e.getMessage());
    }
}
