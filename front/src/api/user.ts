import { apiFetch } from "./client";

export interface SearchUser {
  id: number;
  nickname: string;
  profileImageUrl: string | null;
}

// ========================================
// 사용자 검색
// GET /api/users/search?keyword=
// ========================================

export async function searchUsers(keyword: string): Promise<SearchUser[]> {
  const trimmedKeyword = keyword.trim();

  if (!trimmedKeyword) {
    return [];
  }

  return apiFetch(
    `/api/users/search?keyword=${encodeURIComponent(trimmedKeyword)}`,
  );
}
