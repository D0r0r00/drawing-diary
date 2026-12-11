export interface FeedTag {
  tagId: number;
  name: string;
}

export interface FeedAuthor {
  userId: number;
  nickname: string;
  profileImageUrl: string | null;
}

export interface FeedDiary {
  id: number;
  title: string;
  content: string;
  imageUrl: string | null;
  createdAt: string;
  categoryName: string | null;
  tags: FeedTag[];
  author: FeedAuthor;
}

export interface RankingItem {
  rank: number;
  diaryId: number;
  title: string;
  thumbnailUrl: string | null;
  totalScore: number;
  authorId: number;
  authorNickname: string;
}
