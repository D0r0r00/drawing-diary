import { useEffect, useState } from "react";

import { useAuthStore } from "../../auth/store/authStore";
import { getNotifications } from "../services/notificationService";

const POLL_INTERVAL = 60_000;

// 사이드바 뱃지용: 마운트 시 + 1분마다 읽지 않은 알림 수 갱신
export function useUnreadCount() {
  const accessToken = useAuthStore((state) => state.accessToken);

  const [count, setCount] = useState(0);

  useEffect(() => {
    if (!accessToken) return;

    let cancelled = false;

    const load = () => {
      getNotifications()
        .then((list) => {
          if (!cancelled) {
            setCount(list.filter((item) => !item.isRead).length);
          }
        })
        .catch(() => {
          // 뱃지는 부가 기능이라 실패해도 조용히 무시
        });
    };

    load();

    const timer = window.setInterval(load, POLL_INTERVAL);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [accessToken]);

  return count;
}
