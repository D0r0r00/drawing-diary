import { useNavigate } from "react-router-dom";
import { Heart, MessageCircle, UserRound } from "lucide-react";
import type { FeedDiary } from "../types/feed";

interface FeedCardProps {
  item: FeedDiary;
}

function formatDate(value: string) {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "";
  }

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}.${month}.${day}`;
}

export default function FeedCard({ item }: FeedCardProps) {
  const navigate = useNavigate();

  const { author } = item;

  const goToDiary = () =>
    navigate(`/diary/${item.id}`, { state: { author: item.author } });

  const goToAuthor = () => {
    if (author.userId > 0) navigate(`/users/${author.userId}`);
  };

  // 카테고리가 있으면 카테고리, 없으면 태그를 보여줌
  const label = item.categoryName
    ? `#${item.categoryName}`
    : item.tags.length > 0
      ? item.tags.map((tag) => `#${tag.name}`).join(" ")
      : "";

  return (
    <article className="feed-card">
      <div className="feed-card-top">
        <button
          type="button"
          className="feed-author"
          onClick={goToAuthor}
          disabled={author.userId <= 0}
        >
          <span className="feed-author-avatar avatar">
            {author.profileImageUrl ? (
              <img src={author.profileImageUrl} alt="" />
            ) : (
              <UserRound size={16} aria-hidden="true" />
            )}
          </span>

          <span className="feed-author-name">{author.nickname}</span>
        </button>

        <span className="feed-card-date">{formatDate(item.createdAt)}</span>
      </div>

      <button type="button" className="feed-image" onClick={goToDiary}>
        {item.imageUrl ? (
          <img src={item.imageUrl} alt={item.title} loading="lazy" />
        ) : (
          <span className="empty-feed-image">그림이 없는 일기예요</span>
        )}
      </button>

      <div className="feed-card-body">
        <h3>{item.title}</h3>

        <p>{item.content}</p>

        {label && <div className="feed-card-category">{label}</div>}
      </div>

      <div className="feed-card-bottom">
        <div className="feed-reactions">
          {/* 좋아요/댓글은 일기 상세에서 처리 */}
          <button type="button" aria-label="좋아요" onClick={goToDiary}>
            <Heart size={20} aria-hidden="true" />
          </button>

          <button type="button" aria-label="댓글" onClick={goToDiary}>
            <MessageCircle size={20} aria-hidden="true" />
          </button>
        </div>

        <button type="button" className="text-button" onClick={goToDiary}>
          일기 보기
        </button>
      </div>
    </article>
  );
}
