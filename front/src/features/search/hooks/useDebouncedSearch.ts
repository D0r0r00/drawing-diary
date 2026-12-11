import { useEffect, useState } from "react";

// 입력이 멈추고 delay(ms) 뒤에 search를 호출하고, 오래된 응답은 버린다.
// (state는 비동기 콜백에서만 바꿔서 effect 안 동기 setState를 피함)
export function useDebouncedSearch<T>(
  query: string,
  search: (q: string) => Promise<T[]>,
  delay = 250,
) {
  const q = query.trim();
  const [done, setDone] = useState<{ q: string; list: T[] }>({
    q: "",
    list: [],
  });

  useEffect(() => {
    if (!q) return;

    let cancelled = false;

    const timer = window.setTimeout(() => {
      search(q)
        .then((list) => {
          if (!cancelled) setDone({ q, list });
        })
        .catch((e) => {
          console.error("검색 실패:", e);
          if (!cancelled) setDone({ q, list: [] });
        });
    }, delay);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
    // search는 모듈 함수라 의존성에서 제외
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, delay]);

  // 현재 검색어에 대한 응답이 아직 안 왔으면 로딩 중
  const loading = q !== "" && done.q !== q;
  const results = q !== "" && done.q === q ? done.list : [];

  return { results, loading };
}
