import { Check, Pencil, Plus, UserRound, Users, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";

import {
  getRoom,
  inviteUsers,
  joinRoom,
  leaveRoom,
  deleteRoom,
} from "../api/room";
import { forgetDraft } from "../features/canvas/utils/draftRooms";

import {
  getFollowers,
  getFollowings,
} from "../features/profile/services/profileService";

import type { FollowUser } from "../features/profile/services/profileService";
import type { RoomInfo } from "../api/room";

import "../features/canvas/styles/room.css";

type Tab = "following" | "followers" | "mutual";

export default function RoomPage() {
  const { roomId } = useParams<{ roomId: string }>();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const id = Number(roomId);
  const currentUserId = Number(localStorage.getItem("userId"));
  const isJoinMode = searchParams.get("join") === "true";

  const [room, setRoom] = useState<RoomInfo | null>(null);

  const [following, setFollowing] = useState<FollowUser[]>([]);
  const [followers, setFollowers] = useState<FollowUser[]>([]);

  const [activeTab, setActiveTab] = useState<Tab>("following");
  const [selectedUsers, setSelectedUsers] = useState<FollowUser[]>([]);

  const [keyword, setKeyword] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);

  const isOwner = room?.ownerId === currentUserId;

  // Room 및 친구 목록 불러오기
  const loadData = useCallback(async () => {
    if (!Number.isInteger(id) || id <= 0) {
      alert("잘못된 Room입니다.");
      navigate("/");
      return;
    }

    try {
      setLoading(true);

      if (isJoinMode) {
        await joinRoom(id);
        setSearchParams({}, { replace: true });
      }

      const [roomData, followingData, followerData] = await Promise.all([
        getRoom(id),
        getFollowings(currentUserId),
        getFollowers(currentUserId),
      ]);

      setRoom(roomData);
      setFollowing(followingData);
      setFollowers(followerData);
    } catch (error) {
      console.error("Room 정보 조회 실패:", error);

      alert(
        error instanceof Error
          ? error.message
          : "그림방 정보를 불러오지 못했습니다.",
      );

      navigate("/");
    } finally {
      setLoading(false);
    }
  }, [id, currentUserId, isJoinMode, navigate, setSearchParams]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // 맞팔 목록
  const mutualUsers = useMemo(() => {
    const followerIds = new Set(followers.map((user) => user.userId));

    return following.filter((user) => followerIds.has(user.userId));
  }, [following, followers]);

  // 현재 탭에 표시할 친구
  const tabUsers = useMemo(() => {
    if (activeTab === "following") return following;
    if (activeTab === "followers") return followers;
    return mutualUsers;
  }, [activeTab, following, followers, mutualUsers]);

  // 이미 참여 중인 사람 제외
  const availableUsers = useMemo(() => {
    const memberIds = new Set(
      room?.members.map((member) => member.userId) ?? [],
    );

    return tabUsers.filter((user) => {
      if (memberIds.has(user.userId)) return false;

      return user.nickname.toLowerCase().includes(keyword.trim().toLowerCase());
    });
  }, [tabUsers, room, keyword]);

  // 친구 선택 및 선택 해제
  const toggleUser = (user: FollowUser) => {
    setSelectedUsers((prev) => {
      const exists = prev.some((item) => item.userId === user.userId);

      if (exists) {
        return prev.filter((item) => item.userId !== user.userId);
      }

      return [...prev, user];
    });
  };

  // 초대
  const handleInvite = async () => {
    if (!selectedUsers.length) {
      alert("초대할 친구를 선택해주세요.");
      return;
    }

    try {
      setSending(true);

      await inviteUsers(
        id,
        selectedUsers.map((user) => user.userId),
      );

      alert("초대를 보냈습니다!");

      setSelectedUsers([]);
      await loadData();
    } catch (error) {
      console.error("친구 초대 실패:", error);

      alert(
        error instanceof Error ? error.message : "친구 초대에 실패했습니다.",
      );
    } finally {
      setSending(false);
    }
  };

  // 캔버스 이동
  const handleStart = () => {
    navigate(`/canvas/${id}`);
  };

  // 방 나가기
  const handleLeave = async () => {
    if (isOwner) {
      alert("방장은 방 나가기 대신 방 삭제를 이용해주세요.");
      return;
    }

    if (!window.confirm("방에서 나가시겠습니까?")) return;

    try {
      await leaveRoom(id);
      forgetDraft(id);
      navigate("/");
    } catch (error) {
      alert(
        error instanceof Error ? error.message : "방 나가기에 실패했습니다.",
      );
    }
  };

  // 방 삭제
  const handleDelete = async () => {
    if (!isOwner) return;

    if (!window.confirm("이 방을 삭제하시겠습니까?")) return;

    try {
      await deleteRoom(id);
      forgetDraft(id);
      navigate("/");
    } catch (error) {
      alert(error instanceof Error ? error.message : "방 삭제에 실패했습니다.");
    }
  };

  if (loading) {
    return <main className="room-page">불러오는 중...</main>;
  }

  if (!room) return null;

  const tabs: { id: Tab; label: string; count: number }[] = [
    { id: "following", label: "팔로잉", count: following.length },
    { id: "followers", label: "팔로워", count: followers.length },
    { id: "mutual", label: "맞팔", count: mutualUsers.length },
  ];

  return (
    <main className="room-page">
      <div className="room-container">
        <header className="room-header">
          <div>
            <h1>친구 초대</h1>
            <p>함께 작업할 친구를 선택하세요.</p>
          </div>

          <button
            className="room-close-button"
            aria-label="닫기"
            onClick={() => navigate("/")}
            type="button"
          >
            <X size={20} aria-hidden="true" />
          </button>
        </header>

        <section className="room-section">
          <div className="room-section-title">
            <h2>작업 방식</h2>
          </div>

          <div className="room-mode-grid">
            <button
              type="button"
              className="room-mode-card"
              onClick={handleStart}
            >
              <span className="mode-icon">
                <Pencil size={20} aria-hidden="true" />
              </span>
              <strong>혼자 작업</strong>
              <span>나만의 그림일기 작성</span>
            </button>

            <button
              type="button"
              className="room-mode-card selected"
              onClick={() => {
                document
                  .getElementById("friend-invite")
                  ?.scrollIntoView({ behavior: "smooth" });
              }}
            >
              <span className="mode-icon">
                <Users size={20} aria-hidden="true" />
              </span>
              <strong>함께 작업</strong>
              <span>친구를 초대해 작업</span>
            </button>
          </div>
        </section>

        <section className="room-section">
          <div className="room-section-title">
            <h2>참여자</h2>
            <span>{room.members.length}명</span>
          </div>

          <div className="room-members">
            {room.members.map((member) => (
              <div className="room-member" key={member.userId}>
                {member.profileImageUrl ? (
                  <img src={member.profileImageUrl} alt="" />
                ) : (
                  <div className="room-avatar-placeholder">
                    <UserRound size={16} aria-hidden="true" />
                  </div>
                )}

                <span>{member.nickname}</span>

                {member.userId === room.ownerId && <small>방장</small>}
              </div>
            ))}
          </div>
        </section>

        <section className="room-section" id="friend-invite">
          <div className="room-section-title">
            <h2>친구 목록</h2>
            <span>여러 명 선택 가능</span>
          </div>

          <div className="room-tabs">
            {tabs.map((tab) => (
              <button
                type="button"
                key={tab.id}
                className={activeTab === tab.id ? "active" : ""}
                onClick={() => setActiveTab(tab.id)}
              >
                {tab.label}
                <span>{tab.count}</span>
              </button>
            ))}
          </div>

          <input
            className="room-filter"
            value={keyword}
            onChange={(event) => setKeyword(event.target.value)}
            placeholder="목록에서 친구 검색"
          />

          <div className="room-friend-list">
            {availableUsers.length === 0 ? (
              <div className="room-empty">
                {keyword ? "검색 결과가 없습니다." : "표시할 친구가 없습니다."}
              </div>
            ) : (
              availableUsers.map((user) => {
                const selected = selectedUsers.some(
                  (item) => item.userId === user.userId,
                );

                return (
                  <button
                    type="button"
                    key={user.userId}
                    className={`room-friend ${selected ? "selected" : ""}`}
                    onClick={() => toggleUser(user)}
                  >
                    {user.profileImageUrl ? (
                      <img
                        src={user.profileImageUrl}
                        alt=""
                        className="room-friend-avatar"
                      />
                    ) : (
                      <span className="room-avatar-placeholder">
                        <UserRound size={16} aria-hidden="true" />
                      </span>
                    )}

                    <span className="room-friend-name">{user.nickname}</span>

                    <span className="room-check">
                      {selected ? (
                        <Check size={16} aria-hidden="true" />
                      ) : (
                        <Plus size={16} aria-hidden="true" />
                      )}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </section>

        {selectedUsers.length > 0 && (
          <section className="room-selected">
            <div className="room-section-title">
              <h2>선택한 친구</h2>
              <span>{selectedUsers.length}명</span>
            </div>

            <div className="room-selected-list">
              {selectedUsers.map((user) => (
                <button
                  type="button"
                  key={user.userId}
                  onClick={() => toggleUser(user)}
                >
                  {user.nickname}
                  <X size={14} aria-hidden="true" />
                </button>
              ))}
            </div>
          </section>
        )}

        <button
          type="button"
          className="room-invite-button"
          onClick={handleInvite}
          disabled={sending || selectedUsers.length === 0}
        >
          {sending
            ? "초대 중..."
            : `선택한 친구 초대 (${selectedUsers.length})`}
        </button>

        <footer className="room-footer">
          <button type="button" onClick={() => navigate("/")}>
            홈으로
          </button>

          {isOwner ? (
            <button type="button" onClick={handleDelete}>
              방 삭제
            </button>
          ) : (
            <button type="button" onClick={handleLeave}>
              방 나가기
            </button>
          )}
        </footer>
      </div>
    </main>
  );
}
