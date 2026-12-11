export interface LoginRequest {
  loginId: string;
  password: string;
}

export interface LoginResponse {
  accessToken: string;
  refreshToken: string;
  userId: number;
}

export interface SignupRequest {
  loginId: string;
  password: string;
  nickname: string;
  email?: string;
}

export interface SignupResponse {
  userId: number;
  email: string;
  nickname: string;
}
