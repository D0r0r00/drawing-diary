import type { RealtimeStatus } from "../hooks/useRealtime";

const LABEL: Record<RealtimeStatus, string> = {
  connecting: "연결 중",
  syncing: "그림 맞추는 중",
  live: "실시간 함께 그리기",
  reconnecting: "다시 연결 중",
  forbidden: "이 방의 멤버가 아니에요",
  unauthorized: "다시 로그인해 주세요",
};

// 캔버스 상단의 실시간 연결 상태 표시
export default function RealtimeBadge({ status }: { status: RealtimeStatus }) {
  return (
    <span
      className={`realtime-badge ${status}`}
      role="status"
      aria-live="polite"
    >
      <i aria-hidden="true" />
      {LABEL[status]}
    </span>
  );
}
