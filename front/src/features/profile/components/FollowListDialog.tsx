import { UserRound } from "lucide-react";
import { useEffect, useState } from "react";

import { getFollowers, getFollowings } from "../services/profileService";

import type { FollowUser } from "../services/profileService";

import "../../canvas/styles/dialogs.css";

interface FollowListDialogProps {
  userId: number;
  mode: "followers" | "followings";
  onSelectUser: (userId: number) => void;
  onClose: () => void;
}

export default function FollowListDialog({
  userId,
  mode,
  onSelectUser,
  onClose,
}: FollowListDialogProps) {
  const [users, setUsers] = useState<FollowUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

    const request =
      mode === "followers" ? getFollowers(userId) : getFollowings(userId);

    request
      .then((list) => {
        if (!cancelled) setUsers(list);
      })
      .catch((e) => {
        if (!cancelled) {
          setError(
            e instanceof Error ? e.message : "목록을 불러오지 못했어요.",
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [userId, mode]);

  return (
    <div
      className="pd-overlay"
      role="dialog"
      aria-modal="true"
      aria-label={mode === "followers" ? "팔로워" : "팔로잉"}
    >
      <div className="pd-dialog">
        <header className="pd-header">
          <span>{mode === "followers" ? "팔로워" : "팔로잉"}</span>
        </header>

        <div className="pd-body">
          {loading && <p className="pd-hint">불러오는 중...</p>}

          {error && <p className="pd-error">{error}</p>}

          {!loading && !error && users.length === 0 && (
            <p className="pd-hint">
              {mode === "followers"
                ? "아직 팔로워가 없어요."
                : "아직 팔로우한 사람이 없어요."}
            </p>
          )}

          <ul className="pf-follow-list">
            {users.map((user) => (
              <li key={user.userId}>
                <button
                  type="button"
                  className="pf-follow-item"
                  onClick={() => onSelectUser(user.userId)}
                >
                  <span className="pf-follow-avatar">
                    {user.profileImageUrl ? (
                      <img src={user.profileImageUrl} alt="" />
                    ) : (
                      <UserRound size={16} aria-hidden="true" />
                    )}
                  </span>

                  <span>@{user.nickname}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>

        <footer className="pd-footer">
          <button type="button" className="pd-button" onClick={onClose}>
            닫기
          </button>
        </footer>
      </div>
    </div>
  );
}
