import { apiFetch } from "../../../api/client";

import type {
  DiaryComment,
  DiaryDetail,
  LikeResult,
  LikeUser,
  Visibility,
} from "../types/diary";

/* eslint-disable @typescript-eslint/no-explicit-any */

// ========================================
// 응답 정규화 (명세와 실제 응답이 다르면 여기만 수정)
// ========================================

function normalizeDiary(raw: any): DiaryDetail {
  return {
    id: raw.id ?? raw.diaryId,
    title: raw.title ?? "",
    content: raw.content ?? raw.textContent ?? "",
    imageUrl: raw.imageUrl ?? raw.thumbnailUrl ?? null,
    categoryName: raw.categoryName ?? null,
    visibility: raw.visibility ?? "PUBLIC",
    createdAt: raw.createdAt ?? "",
    tags: Array.isArray(raw.tags) ? raw.tags : [],
    canvasData: raw.canvasData ?? null,
  };
}

function normalizeComment(raw: any): DiaryComment {
  return {
    id: raw.id ?? raw.commentId,
    userId: raw.userId ?? 0,
    nickname: raw.nickname ?? "알 수 없음",
    content: raw.content ?? "",
    createdAt: raw.createdAt ?? "",
  };
}

function normalizeLikeUser(raw: any): LikeUser {
  return {
    userId: raw.userId ?? raw.id ?? 0,
    nickname: raw.nickname ?? "알 수 없음",
    profileImageUrl: raw.profileImageUrl ?? null,
  };
}

function toList(data: any): any[] {
  return Array.isArray(data) ? data : [];
}

/* eslint-enable @typescript-eslint/no-explicit-any */

// ========================================
// 일기
// ========================================

export async function getDiary(diaryId: number): Promise<DiaryDetail> {
  const data = await apiFetch(`/api/diaries/${diaryId}`);

  return normalizeDiary(data);
}

export interface UpdateDiaryPayload {
  title?: string;
  textContent?: string; // 주의: content가 아니라 textContent
  visibility?: Visibility;
  tags?: string[]; // 전체 교체. 생략=유지, []=전부 삭제
}

export async function updateDiary(
  diaryId: number,
  patch: UpdateDiaryPayload,
): Promise<void> {
  await apiFetch(`/api/diaries/${diaryId}`, {
    method: "PATCH",
    body: JSON.stringify(patch),
  });
}

export async function deleteDiary(diaryId: number): Promise<void> {
  await apiFetch(`/api/diaries/${diaryId}`, { method: "DELETE" });
}

// 내가 협업자인 일기 id 목록 (삭제 버튼 노출 여부 판단용)
export async function getMyDiaryIds(): Promise<number[]> {
  const data = await apiFetch("/api/diaries/my");

  return toList(data)
    .map((item) => item.id ?? item.diaryId)
    .filter((id): id is number => typeof id === "number");
}

// ========================================
// 좋아요
// ========================================

export async function getLikes(diaryId: number): Promise<LikeUser[]> {
  const data = await apiFetch(`/api/diaries/${diaryId}/likes`);

  return toList(data).map(normalizeLikeUser);
}

export async function likeDiary(diaryId: number): Promise<LikeResult> {
  return apiFetch(`/api/diaries/${diaryId}/likes`, { method: "POST" });
}

export async function unlikeDiary(diaryId: number): Promise<LikeResult> {
  return apiFetch(`/api/diaries/${diaryId}/likes`, { method: "DELETE" });
}

// ========================================
// 댓글
// ========================================

export async function getComments(diaryId: number): Promise<DiaryComment[]> {
  const data = await apiFetch(`/api/diaries/${diaryId}/comments`);

  return toList(data).map(normalizeComment);
}

export async function createComment(
  diaryId: number,
  content: string,
): Promise<void> {
  await apiFetch(`/api/diaries/${diaryId}/comments`, {
    method: "POST",
    body: JSON.stringify({ content }),
  });
}

export async function updateComment(
  commentId: number,
  content: string,
): Promise<void> {
  await apiFetch(`/api/comments/${commentId}`, {
    method: "PATCH",
    body: JSON.stringify({ content }),
  });
}

export async function deleteComment(commentId: number): Promise<void> {
  await apiFetch(`/api/comments/${commentId}`, { method: "DELETE" });
}
