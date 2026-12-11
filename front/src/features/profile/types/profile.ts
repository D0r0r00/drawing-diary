export interface ProfileUser {
  id: number;
  email?: string;
  nickname: string;
  profileImageUrl: string | null;

  bio?: string;

  followerCount?: number;
  followingCount?: number;

  // 타인 프로필에서만 의미 있음 (내가 팔로우 중인지)
  isFollowing?: boolean;
}

export interface Diary {
  id: number;

  title: string;
  content: string;

  thumbnailUrl: string | null;
  imageUrl: string | null;

  createdAt: string;

  categoryId?: number;
  categoryName?: string;

  visibility?: "PUBLIC" | "PRIVATE" | "FOLLOWERS_ONLY";
}

export interface Activity {
  date: string;
  count: number;
}

export interface Category {
  id: number;
  name: string;
}

export interface ProfilePatch {
  nickname?: string;
  profileImageUrl?: string;
  bio?: string;
}
