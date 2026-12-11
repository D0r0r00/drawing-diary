import { useCallback, useEffect, useState } from "react";

import { FEED_PAGE_SIZE } from "../services/homeService";
import type { FeedDiary } from "../types/feed";

// fetchPage는 컴포넌트 밖에 선언된(참조가 바뀌지 않는) 함수를 넘길 것
type FetchPage = (cursor?: number) => Promise<FeedDiary[]>;

export function useDiaryPages(fetchPage: FetchPage) {
  const [items, setItems] = useState<FeedDiary[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const [hasMore, setHasMore] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  // 첫 페이지
  useEffect(() => {
    let cancelled = false;

    fetchPage()
      .then((page) => {
        if (cancelled) return;

        setItems(page);
        setHasMore(page.length >= FEED_PAGE_SIZE);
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
  }, [fetchPage, reloadKey]);

  // 다음 페이지: 마지막 항목의 diaryId가 cursor
  const loadMore = useCallback(async () => {
    if (loadingMore || !hasMore || items.length === 0) return;

    const cursor = items[items.length - 1].id;

    try {
      setLoadingMore(true);

      const page = await fetchPage(cursor);

      setItems((prev) => {
        const existing = new Set(prev.map((item) => item.id));

        return [...prev, ...page.filter((item) => !existing.has(item.id))];
      });

      setHasMore(page.length >= FEED_PAGE_SIZE);
    } catch (e) {
      setError(e instanceof Error ? e.message : "불러오지 못했습니다.");
    } finally {
      setLoadingMore(false);
    }
  }, [fetchPage, hasMore, items, loadingMore]);

  const reload = useCallback(() => {
    setLoading(true);
    setError("");
    setReloadKey((key) => key + 1);
  }, []);

  return { items, loading, loadingMore, error, hasMore, loadMore, reload };
}
