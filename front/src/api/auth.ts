import { API_BASE_URL } from "./config";

import type {
  LoginRequest,
  LoginResponse,
  SignupRequest,
  SignupResponse,
} from "../features/auth/types/auth";

async function readMessage(response: Response, fallback: string) {
  try {
    const body = await response.json();

    if (typeof body?.message === "string" && body.message) {
      return body.message as string;
    }
  } catch {
    // JSON이 아니면 fallback
  }

  return fallback;
}

// ========================================
// 로그인
// ========================================

export async function login(data: LoginRequest): Promise<LoginResponse> {
  const response = await fetch(`${API_BASE_URL}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });

  if (!response.ok) {
    throw new Error(
      await readMessage(response, "이메일 또는 비밀번호가 올바르지 않습니다."),
    );
  }

  return response.json();
}

// ========================================
// 회원가입
// ========================================

export async function signup(data: SignupRequest): Promise<SignupResponse> {
  const response = await fetch(`${API_BASE_URL}/api/auth/signup`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });

  if (!response.ok) {
    throw new Error(await readMessage(response, "회원가입에 실패했습니다."));
  }

  return response.json();
}

// ========================================
// Access Token 갱신
// ========================================

export interface RefreshResponse {
  accessToken: string;
  userId: number;
}

export async function refreshAccessToken(
  refreshToken: string,
): Promise<RefreshResponse> {
  const response = await fetch(`${API_BASE_URL}/api/auth/refresh`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refreshToken }),
  });

  if (!response.ok) {
    throw new Error("토큰 갱신에 실패했습니다.");
  }

  return response.json();
}

// ========================================
// 로그아웃 (멱등: 항상 200)
// ========================================

export async function logout(refreshToken: string): Promise<void> {
  const response = await fetch(`${API_BASE_URL}/api/auth/logout`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refreshToken }),
  });

  if (!response.ok) {
    throw new Error("로그아웃 요청에 실패했습니다.");
  }
}
