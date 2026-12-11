import { Link } from "react-router-dom";
import { UserRound } from "lucide-react";
import type { User } from "../types/user";

interface ProfileSummaryProps {
  user: User | null;
  loading?: boolean;
}

export default function ProfileSummary({
  user,
  loading = false,
}: ProfileSummaryProps) {
  if (loading) {
    return (
      <div className="sidebar-profile">
        <div className="profile-avatar skeleton" />
        <div className="profile-name-skeleton skeleton" />
      </div>
    );
  }

  return (
    <Link to="/profile" className="sidebar-profile">
      <div className="profile-avatar avatar">
        {user?.profileImageUrl ? (
          <img src={user.profileImageUrl} alt="" />
        ) : (
          <UserRound size={18} aria-hidden="true" />
        )}
      </div>

      <div className="profile-text">
        <span className="profile-user-name">{user?.nickname ?? "guest"}</span>
        <span className="profile-sub">내 일기장 보기</span>
      </div>
    </Link>
  );
}
