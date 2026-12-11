import FeedCard from "./FeedCard";

import { useDiaryPages } from "../hooks/useDiaryPages";
import { getFeed } from "../services/homeService";

import type { FeedDiary } from "../types/feed";

// 훅에 넘기는 함수는 참조가 고정되어야 하므로 컴포넌트 밖에 선언
const fetchFeed = (cursor?: number): Promise<FeedDiary[]> => getFeed(cursor);

export default function Feed() {
  const { items, loading, loadingMore, error, hasMore, loadMore, reload } =
    useDiaryPages(fetchFeed);

  if (loading) {
    return (
      <section className="feed-section">
        <div className="feed-state">불러오는 중...</div>
      </section>
    );
  }

  if (error && items.length === 0) {
    return (
      <section className="feed-section">
        <div className="feed-state">
          <p>{error}</p>

          <button type="button" className="text-button" onClick={reload}>
            다시 시도
          </button>
        </div>
      </section>
    );
  }

  if (items.length === 0) {
    return (
      <section className="feed-section">
        <div className="feed-state">
          <strong>아직 피드가 비어있어요</strong>
          <p>다른 사람을 팔로우하면 일기가 여기에 나타나요.</p>
        </div>
      </section>
    );
  }

  return (
    <section className="feed-section">
      <div className="feed-list">
        {items.map((diary) => (
          <FeedCard key={diary.id} item={diary} />
        ))}
      </div>

      {error && <p className="feed-state">{error}</p>}

      {hasMore && (
        <div className="feed-more">
          <button
            type="button"
            className="text-button"
            onClick={loadMore}
            disabled={loadingMore}
          >
            {loadingMore ? "불러오는 중..." : "더 보기"}
          </button>
        </div>
      )}
    </section>
  );
}
