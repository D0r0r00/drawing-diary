import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

import { getRankings, RANKING_PAGE_SIZE } from "../services/homeService";

import type { RankingItem } from "../types/feed";

export default function RankingPreview() {
  const navigate = useNavigate();

  const [items, setItems] = useState<RankingItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;

    getRankings(0)
      .then((page) => {
        if (cancelled) return;

        setItems(page);
        setHasMore(page.length >= RANKING_PAGE_SIZE);
      })
      .catch((e) => {
        if (cancelled) return;

        setError(e instanceof Error ? e.message : "불러오지 못했습니다.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  // offset = 지금까지 불러온 개수
  const loadMore = useCallback(async () => {
    if (loadingMore || !hasMore) return;

    try {
      setLoadingMore(true);

      const page = await getRankings(items.length);

      setItems((prev) => [...prev, ...page]);
      setHasMore(page.length >= RANKING_PAGE_SIZE);
    } catch (e) {
      setError(e instanceof Error ? e.message : "불러오지 못했습니다.");
    } finally {
      setLoadingMore(false);
    }
  }, [hasMore, items.length, loadingMore]);

  const reload = () => {
    setLoading(true);
    setError("");
    setReloadKey((key) => key + 1);
  };

  if (loading) {
    return (
      <section className="ranking-section">
        <div className="feed-state">불러오는 중...</div>
      </section>
    );
  }

  if (error && items.length === 0) {
    return (
      <section className="ranking-section">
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
      <section className="ranking-section">
        <div className="feed-state">
          <p>아직 랭킹에 오른 일기가 없어요.</p>
          <p>AI 점수가 매겨진 공개 일기만 표시돼요.</p>
        </div>
      </section>
    );
  }

  return (
    <section className="ranking-section">
      <ol className="ranking-list">
        {items.map((item) => (
          <li
            key={item.diaryId}
            className={`ranking-item ${item.rank <= 3 ? "top-ranking" : ""}`}
            onClick={() =>
              navigate(`/diary/${item.diaryId}`, {
                state: {
                  author: {
                    userId: item.authorId,
                    nickname: item.authorNickname,
                    profileImageUrl: null,
                  },
                },
              })
            }
          >
            <span className="ranking-number">{item.rank}</span>

            <span className="ranking-avatar">
              {item.thumbnailUrl ? (
                <img src={item.thumbnailUrl} alt="" loading="lazy" />
              ) : null}
            </span>

            <span className="ranking-info">
              <h3>{item.title}</h3>
              <span>@{item.authorNickname}</span>
            </span>

            <span className="ranking-score">
              <strong>{item.totalScore}</strong>
              <small>점</small>
            </span>
          </li>
        ))}
      </ol>

      {error && <p className="feed-state">{error}</p>}

      {hasMore && (
        <div className="feed-more">
          <button
            type="button"
            className="btn"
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
