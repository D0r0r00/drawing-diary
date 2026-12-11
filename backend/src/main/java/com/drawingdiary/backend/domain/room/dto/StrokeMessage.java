package com.drawingdiary.backend.domain.room.dto;

/**
 * 실시간 드로잉에서 주고받는 획 하나. 서버는 내용을 해석하지 않고 그대로 중계한다.
 *
 * @param senderId 보낸 사람. 클라이언트가 보낸 값은 무시되고 서버가 인증 정보로 덮어쓴다
 * @param tool     "pen", "eraser" 등 — 프론트 캔버스의 도구 이름 그대로
 * @param color    "#rrggbb"
 * @param size     선 굵기
 * @param opacity  0~1
 * @param points   [[x, y], [x, y], ...] 획을 이루는 점들
 */
public record StrokeMessage(
        Long senderId,
        String tool,
        String color,
        Double size,
        Double opacity,
        int[][] points
) {
    public StrokeMessage withSenderId(Long senderId) {
        return new StrokeMessage(senderId, tool, color, size, opacity, points);
    }
}
