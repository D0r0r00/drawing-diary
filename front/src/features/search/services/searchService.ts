import { apiFetch } from "../../../api/client";

export interface SearchUser {
  userId: number;
  nickname: string;
  profileImageUrl: string | null;
}

export interface SearchTag {
  tagId: number;
  name: string;
}

/* eslint-disable @typescript-eslint/no-explicit-any */

// 사용자 검색: keyword는 필수 (빈 값이면 호출하지 않음)
export async function searchUsers(keyword: string): Promise<SearchUser[]> {
  const q = keyword.trim();
  if (!q) return [];

  const data = await apiFetch(
    `/api/users/search?keyword=${encodeURIComponent(q)}`,
  );

  if (!Array.isArray(data)) return [];

  return data.map((raw: any) => ({
    userId: raw.id ?? raw.userId,
    nickname: raw.nickname ?? "",
    profileImageUrl: raw.profileImageUrl ?? null,
  }));
}

// 태그 검색 (이름 부분 일치). q가 비면 서버도 [] 반환
export async function searchTags(query: string): Promise<SearchTag[]> {
  const q = query.trim().replace(/^#+/, "");
  if (!q) return [];

  const data = await apiFetch(`/api/tags/search?q=${encodeURIComponent(q)}`);

  if (!Array.isArray(data)) return [];

  return data.map((raw: any) => ({
    tagId: raw.tagId ?? raw.id,
    name: raw.name ?? "",
  }));
}

/* eslint-enable @typescript-eslint/no-explicit-any */
