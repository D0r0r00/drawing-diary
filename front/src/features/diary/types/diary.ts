export type Visibility = "PUBLIC" | "FOLLOWERS_ONLY" | "PRIVATE";

export interface DiaryTag {
  tagId: number;
  name: string;
}

export interface DiaryDetail {
  id: number;
  title: string;
  content: string;
  imageUrl: string | null;
  categoryName: string | null;
  visibility: Visibility;
  createdAt: string;
  tags: DiaryTag[];
  canvasData?: string | null; // 원본 그림 base64 (그림 무드 분석용)
}

export interface DiaryComment {
  id: number;
  userId: number;
  nickname: string;
  content: string;
  createdAt: string;
}

export interface LikeUser {
  userId: number;
  nickname: string;
  profileImageUrl: string | null;
}

export interface LikeResult {
  diaryId: number;
  liked: boolean;
  likeCount: number;
}
