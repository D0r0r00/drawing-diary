import { apiFetch } from "../../../api/client";

import type { User } from "../types/user";
import type { FeedDiary, RankingItem } from "../types/feed";

export const FEED_PAGE_SIZE = 10;
export const RANKING_PAGE_SIZE = 20;

// ========================================
// 내 정보
// ========================================

export async function getMyProfile(): Promise<User> {
  return apiFetch("/api/users/me");
}

// ========================================
// 응답 정규화
// 명세와 실제 응답이 달라지면 여기만 고치면 됨
// ========================================

/* eslint-disable @typescript-eslint/no-explicit-any */
function normalizeDiary(raw: any): FeedDiary {
  return {
    // id/diaryId, thumbnailUrl/img 는 명세상 둘 다 내려옴 (커서는 diaryId 기준)
    id: raw.id ?? raw.diaryId,
    title: raw.title ?? "",
    content: raw.content ?? raw.textContent ?? "",
    imageUrl: raw.thumbnailUrl ?? raw.img ?? null,
    createdAt: raw.createdAt ?? "",
    categoryName: raw.categoryName ?? null,
    tags: Array.isArray(raw.tags) ? raw.tags : [],
    author: {
      userId: raw.user?.userId ?? raw.user?.id ?? 0,
      nickname: raw.user?.nickname ?? "알 수 없음",
      profileImageUrl: raw.user?.profileImageUrl ?? null,
    },
  };
}

function normalizeRanking(raw: any): RankingItem {
  return {
    rank: raw.rank,
    diaryId: raw.diaryId ?? raw.id,
    title: raw.title ?? "",
    thumbnailUrl: raw.thumbnailUrl ?? null,
    totalScore: raw.totalScore ?? 0,
    authorId: raw.authorId ?? 0,
    authorNickname: raw.authorNickname ?? "알 수 없음",
  };
}

function toList(data: any): any[] {
  return Array.isArray(data) ? data : [];
}
/* eslint-enable @typescript-eslint/no-explicit-any */

function buildQuery(params: Record<string, number | undefined>) {
  const query = new URLSearchParams();

  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined) {
      query.set(key, String(value));
    }
  });

  return query.toString();
}

// ========================================
// 팔로잉 피드
// GET /api/feed?cursor=&limit=
// ========================================

export async function getFeed(
  cursor?: number,
  limit = FEED_PAGE_SIZE,
): Promise<FeedDiary[]> {
  const data = await apiFetch(`/api/feed?${buildQuery({ cursor, limit })}`);

  return toList(data).map(normalizeDiary);
}

// ========================================
// 탐색 (PUBLIC 전체)
// GET /api/explore?cursor=&limit=
// ========================================

export async function getExplore(
  cursor?: number,
  limit = FEED_PAGE_SIZE,
): Promise<FeedDiary[]> {
  const data = await apiFetch(`/api/explore?${buildQuery({ cursor, limit })}`);

  return toList(data).map(normalizeDiary);
}

// ========================================
// 랜덤 추천 (페이지네이션 없음, limit 최대 20)
// GET /api/explore/random?limit=
// ========================================

export async function getRandomExplore(limit = 10): Promise<FeedDiary[]> {
  const data = await apiFetch(`/api/explore/random?${buildQuery({ limit })}`);

  return toList(data).map(normalizeDiary);
}

// ========================================
// 전체 랭킹 (offset 방식)
// GET /api/rankings?offset=&limit=
// ========================================

export async function getRankings(
  offset = 0,
  limit = RANKING_PAGE_SIZE,
): Promise<RankingItem[]> {
  const data = await apiFetch(`/api/rankings?${buildQuery({ offset, limit })}`);

  return toList(data).map(normalizeRanking);
}
