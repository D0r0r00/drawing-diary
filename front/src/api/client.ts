import { useAuthStore } from "../features/auth/store/authStore";
import { API_BASE_URL } from "./config";

// ========================================
// 에러 타입
// ========================================

export class ApiError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

const DEFAULT_MESSAGES: Record<number, string> = {
  400: "잘못된 요청입니다.",
  401: "로그인이 필요합니다.",
  403: "접근 권한이 없습니다.",
  404: "요청한 대상을 찾을 수 없습니다.",
  409: "이미 처리된 요청이거나 충돌이 발생했습니다.",
  502: "AI 서버와 통신하지 못했습니다.",
};

// 에러 응답은 3가지 형식이 있음
// 1) { message }  2) { code, message }  3) Spring 기본 { timestamp, status, error, path }
// → 상태 코드로 먼저 판단하고, message는 있을 때만 사용
async function parseError(response: Response): Promise<ApiError> {
  let message = DEFAULT_MESSAGES[response.status] ?? "요청에 실패했습니다.";
  let code: string | undefined;

  try {
    const body = await response.json();

    if (typeof body?.message === "string" && body.message) {
      message = body.message;
    }

    if (typeof body?.code === "string") {
      code = body.code;
    }
  } catch {
    // JSON이 아닌 응답이면 기본 메시지 사용
  }

  return new ApiError(message, response.status, code);
}

// ========================================
// Access Token 갱신 (동시 요청은 한 번만)
// ========================================

let refreshPromise: Promise<string | null> | null = null;

async function requestRefresh(): Promise<string | null> {
  const { refreshToken, updateAccessToken } = useAuthStore.getState();

  if (!refreshToken) {
    return null;
  }

  try {
    const response = await fetch(`${API_BASE_URL}/api/auth/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refreshToken }),
    });

    if (!response.ok) {
      return null;
    }

    const data = await response.json();

    if (!data.accessToken) {
      return null;
    }

    // localStorage + zustand 둘 다 갱신
    updateAccessToken(data.accessToken);

    return data.accessToken as string;
  } catch (error) {
    console.error("Access Token 갱신 실패:", error);
    return null;
  }
}

// 실시간 협업(WebSocket)도 같은 재발급 로직을 쓰도록 export
export function refreshAccessToken(): Promise<string | null> {
  if (!refreshPromise) {
    refreshPromise = requestRefresh().finally(() => {
      refreshPromise = null;
    });
  }

  return refreshPromise;
}

// ========================================
// API 요청
// ========================================

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function apiFetch<T = any>(
  endpoint: string,
  options: RequestInit = {},
): Promise<T> {
  const request = (token: string | null) => {
    const headers = new Headers(options.headers);

    // FormData는 브라우저가 boundary와 함께 Content-Type을 붙이므로 건드리면 안 됨
    const isFormData = options.body instanceof FormData;

    if (options.body && !isFormData && !headers.has("Content-Type")) {
      headers.set("Content-Type", "application/json");
    }

    if (token) {
      headers.set("Authorization", `Bearer ${token}`);
    }

    return fetch(`${API_BASE_URL}${endpoint}`, {
      ...options,
      headers,
    });
  };

  let response = await request(useAuthStore.getState().accessToken);

  // 401만 refresh 대상 (403은 권한 문제라 refresh해도 소용없음)
  if (response.status === 401) {
    const newAccessToken = await refreshAccessToken();

    if (newAccessToken) {
      response = await request(newAccessToken);
    } else {
      // refresh도 실패 → 로그인 상태 초기화
      // store의 accessToken이 null이 되면 ProtectedRoute가 /login으로 보내줌
      // (window.location 이동은 basename 때문에 쓰지 않음)
      useAuthStore.getState().logout();

      throw new ApiError(
        "로그인이 만료되었습니다. 다시 로그인해주세요.",
        401,
        "TOKEN_EXPIRED",
      );
    }
  }

  if (!response.ok) {
    throw await parseError(response);
  }

  // 본문 없는 200 / 204
  const text = await response.text();

  return (text ? JSON.parse(text) : null) as T;
}
