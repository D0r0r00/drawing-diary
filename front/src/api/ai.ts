import { apiFetch, ApiError } from "./client";

// ========================================
// 선화 가이드
// ========================================

export interface GuideItem {
  style: string;
  styleName: string;
  imageUrl: string | null;
  error?: string;
}

// 첫 호출은 AI 서버가 깨어나는 데 최대 60~65초 걸림
export async function generateGuides(
  roomId: number,
  text: string,
): Promise<GuideItem[]> {
  const data = await apiFetch(`/api/rooms/${roomId}/ai-guide`, {
    method: "POST",
    body: JSON.stringify({ text }),
  });

  return Array.isArray(data?.guides) ? data.guides : [];
}

// ========================================
// AI 점수
// ========================================

export interface AiScore {
  diaryId: number;
  relevanceScore: number;
  colorScore: number;
  likeScore: number;
  totalScore: number;
  feedback: string | null;
}

// 점수가 없으면 404 → null
export async function getAiScore(diaryId: number): Promise<AiScore | null> {
  try {
    return await apiFetch(`/api/diaries/${diaryId}/scores`);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) {
      return null;
    }

    throw error;
  }
}

// 일기의 협업자만 가능. 이미지 없으면 400, AI 서버 문제면 502
export async function requestAiScore(diaryId: number): Promise<AiScore> {
  return apiFetch(`/api/diaries/${diaryId}/ai-score`, { method: "POST" });
}
