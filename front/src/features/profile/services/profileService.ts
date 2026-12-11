import { apiFetch } from "../../../api/client";

import type {
  Category,
  Diary,
  ProfilePatch,
  ProfileUser,
} from "../types/profile";

/* eslint-disable @typescript-eslint/no-explicit-any */

export interface FollowUser {
  userId: number;
  nickname: string;
  profileImageUrl: string | null;
}

function normalizeFollowUsers(data: any): FollowUser[] {
  const list = Array.isArray(data)
    ? data
    : (data?.content ?? data?.users ?? data?.members ?? []);

  return list.map((user: any) => ({
    userId: user.userId ?? user.id,
    nickname: user.nickname,
    profileImageUrl: user.profileImageUrl ?? null,
  }));
}

// ========================================
// 프로필
// ========================================

// 내 프로필 조회
export async function getMyProfile(): Promise<ProfileUser> {
  const raw = await apiFetch("/api/users/me");

  return {
    id: raw.id ?? raw.userId,
    email: raw.email ?? undefined,
    nickname: raw.nickname,
    profileImageUrl: raw.profileImageUrl ?? null,
    bio: raw.bio ?? undefined,
    followerCount: raw.followerCount ?? 0,
    followingCount: raw.followingCount ?? 0,
  };
}

// 타인 프로필 조회 (존재하지 않거나 탈퇴한 유저면 404)
export async function getUserProfile(userId: number): Promise<ProfileUser> {
  const raw = await apiFetch(`/api/users/${userId}`);

  return {
    id: raw.userId ?? raw.id,
    nickname: raw.nickname,
    profileImageUrl: raw.profileImageUrl ?? null,
    bio: raw.bio ?? undefined,
    followerCount: raw.followerCount ?? 0,
    followingCount: raw.followingCount ?? 0,
    isFollowing: Boolean(raw.isFollowing),
  };
}

// 프로필 수정 (보낸 필드만 반영)
export async function updateMyProfile(patch: ProfilePatch): Promise<{
  nickname: string;
  profileImageUrl: string | null;
  bio: string | undefined;
}> {
  const raw = await apiFetch("/api/users/me", {
    method: "PATCH",
    body: JSON.stringify(patch),
  });

  return {
    nickname: raw?.nickname ?? patch.nickname,
    profileImageUrl:
      (raw ? raw.profileImageUrl : patch.profileImageUrl) || null,
    bio: (raw ? raw.bio : patch.bio) || undefined,
  };
}

// ========================================
// 일기
// ========================================

function normalizeDiary(raw: any): Diary {
  const image = raw.thumbnailUrl ?? raw.img ?? null;

  return {
    id: raw.id ?? raw.diaryId,
    title: raw.title ?? "",
    content: raw.content ?? raw.textContent ?? "",
    thumbnailUrl: image,
    imageUrl: image,
    createdAt: raw.createdAt ?? "",
    categoryId: raw.categoryId ?? undefined,
    categoryName: raw.categoryName ?? undefined,
    visibility: raw.visibility ?? undefined,
  };
}

// 내 일기 목록
export async function getMyDiaries(): Promise<Diary[]> {
  const data = await apiFetch("/api/diaries/my");

  return Array.isArray(data) ? data.map(normalizeDiary) : [];
}

// 타인 일기 목록 (내가 볼 수 있는 것만, 커서 방식)
// 한 번에 최대 50개 → 최대 5페이지(250개)까지 이어서 불러옴
export async function getUserDiaries(userId: number): Promise<Diary[]> {
  const PAGE_SIZE = 50;
  const all: Diary[] = [];

  let cursor: number | undefined;

  for (let page = 0; page < 5; page++) {
    const query = new URLSearchParams({ limit: String(PAGE_SIZE) });

    if (cursor !== undefined) {
      query.set("cursor", String(cursor));
    }

    const data = await apiFetch(`/api/users/${userId}/diaries?${query}`);

    const list: any[] = Array.isArray(data) ? data : [];

    all.push(...list.map(normalizeDiary));

    if (list.length < PAGE_SIZE) break;

    cursor = all[all.length - 1].id;
  }

  return all;
}

// ========================================
// 카테고리 (내 것만)
// ========================================

function normalizeCategory(raw: any): Category {
  return {
    id: raw.categoryId ?? raw.id,
    name: raw.name ?? "",
  };
}

export async function getMyCategories(): Promise<Category[]> {
  const data = await apiFetch("/api/users/me/categories");

  return Array.isArray(data) ? data.map(normalizeCategory) : [];
}

// 같은 이름이 있으면 409
export async function createCategory(name: string): Promise<Category> {
  const raw = await apiFetch("/api/users/me/categories", {
    method: "POST",
    body: JSON.stringify({ name }),
  });

  return normalizeCategory(raw);
}

export async function updateCategory(
  categoryId: number,
  name: string,
): Promise<Category> {
  const raw = await apiFetch(`/api/users/me/categories/${categoryId}`, {
    method: "PATCH",
    body: JSON.stringify({ name }),
  });

  return normalizeCategory(raw ?? { categoryId, name });
}

// 이 카테고리를 쓰던 일기는 삭제되지 않고 카테고리만 null이 됨
export async function deleteCategory(categoryId: number): Promise<void> {
  await apiFetch(`/api/users/me/categories/${categoryId}`, {
    method: "DELETE",
  });
}

// ========================================
// 팔로우
// ========================================

export async function followUser(userId: number): Promise<void> {
  await apiFetch(`/api/users/${userId}/follow`, {
    method: "POST",
  });
}

export async function unfollowUser(userId: number): Promise<void> {
  await apiFetch(`/api/users/${userId}/follow`, {
    method: "DELETE",
  });
}

export async function getFollowers(userId: number): Promise<FollowUser[]> {
  const data = await apiFetch(`/api/users/${userId}/followers`);

  return normalizeFollowUsers(data);
}

export async function getFollowings(userId: number): Promise<FollowUser[]> {
  const data = await apiFetch(`/api/users/${userId}/followings`);

  return normalizeFollowUsers(data);
}
