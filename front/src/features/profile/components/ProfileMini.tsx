import { UserRound } from "lucide-react";
import type { ProfileUser } from "../types/profile";

interface ProfileMiniProps {
  user: ProfileUser;
  isMe: boolean;
  followBusy: boolean;
  onToggleFollow: () => void;
  onEdit: () => void;
  onShowFollowers: () => void;
  onShowFollowings: () => void;
}

export default function ProfileMini({
  user,
  isMe,
  followBusy,
  onToggleFollow,
  onEdit,
  onShowFollowers,
  onShowFollowings,
}: ProfileMiniProps) {
  return (
    <section className="profile-mini">
      <div className="profile-mini-avatar">
        {user.profileImageUrl ? (
          <img src={user.profileImageUrl} alt={user.nickname} />
        ) : (
          <UserRound size={36} aria-hidden="true" />
        )}
      </div>

      <div className="profile-mini-info">
        <h2 className="profile-mini-name">{user.nickname}</h2>

        {user.bio && <p className="profile-mini-bio">{user.bio}</p>}
      </div>

      <div className="profile-mini-meta">
        <button type="button" className="pf-clickable" onClick={onShowFollowings}>
          <strong>{user.followingCount ?? 0}</strong>
          <span>팔로잉</span>
        </button>

        <button type="button" className="pf-clickable" onClick={onShowFollowers}>
          <strong>{user.followerCount ?? 0}</strong>
          <span>팔로워</span>
        </button>
      </div>

      <div className="pf-actions">
        {isMe ? (
          <button type="button" className="pf-button" onClick={onEdit}>
            프로필 수정
          </button>
        ) : (
          <button
            type="button"
            className={`pf-button ${user.isFollowing ? "" : "primary"}`}
            onClick={onToggleFollow}
            disabled={followBusy}
          >
            {user.isFollowing ? "팔로잉" : "팔로우"}
          </button>
        )}
      </div>
    </section>
  );
}
