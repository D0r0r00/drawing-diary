package com.drawingdiary.backend.security;

import lombok.Getter;

/**
 * STOMP 연결·구독 거부. StompErrorHandler가 이 예외의 code를 ERROR 프레임의 message 헤더에 실어,
 * 프론트가 REST의 401 응답과 같은 값(TOKEN_MISSING 등)으로 사유를 구분하게 한다.
 */
@Getter
public class StompRejectedException extends RuntimeException {

    private final AuthErrorCode errorCode;

    public StompRejectedException(AuthErrorCode errorCode) {
        super(errorCode.name());
        this.errorCode = errorCode;
    }
}
