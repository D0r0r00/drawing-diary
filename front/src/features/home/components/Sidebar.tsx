import { PenLine, Settings } from "lucide-react";
import { Link } from "react-router-dom";
import ProfileSummary from "./ProfileSummary";
import HomeNavigation from "./HomeNavigation";
import { useCreateDiary } from "../hooks/useCreateDiary";
import type { User } from "../types/user";
import LogoutButton from "../../../components/common/LogoutButton";

interface SidebarProps {
  user: User | null;
  loading?: boolean;
  unreadCount?: number;
}

// 데스크톱/태블릿 좌측 내비게이션 레일 (모바일에서는 숨김)
export default function Sidebar({
  user,
  loading = false,
  unreadCount = 0,
}: SidebarProps) {
  const { creating, createDiary } = useCreateDiary();

  return (
    <aside className="home-sidebar">
      <Link to="/" className="sidebar-brand">
        <span className="sidebar-brand-mark">
          <PenLine size={18} aria-hidden="true" />
        </span>
        <span className="sidebar-brand-text">drawing diary</span>
      </Link>

      <HomeNavigation unreadCount={unreadCount} />

      <button
        type="button"
        className="create-diary-button"
        onClick={createDiary}
        disabled={creating}
      >
        <PenLine size={18} aria-hidden="true" />
        <span>{creating ? "생성 중..." : "그림일기 쓰기"}</span>
      </button>

      <div className="sidebar-footer">
        <ProfileSummary user={user} loading={loading} />
        {!loading && user && (
          <>
            <Link
              to="/settings"
              className="icon-btn"
              aria-label="설정"
              title="설정"
            >
              <Settings size={18} aria-hidden="true" />
            </Link>
            <LogoutButton />
          </>
        )}
      </div>
    </aside>
  );
}
