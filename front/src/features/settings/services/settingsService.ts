import { apiFetch } from "../../../api/client";

// 회원 탈퇴 (소프트 삭제, 즉시 refreshToken 폐기)
export async function deleteAccount(): Promise<void> {
  await apiFetch("/api/users/me", { method: "DELETE" });
}
