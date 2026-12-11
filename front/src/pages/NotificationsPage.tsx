import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, Bell, Heart, Mail, MessageCircle, UserPlus } from "lucide-react";
import type { ReactNode } from "react";

import {
  getNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from "../features/notification/services/notificationService";

import { formatDateTime } from "../features/diary/utils/format";

import type { AppNotification } from "../features/notification/types/notification";

// 윈도우 껍데기(dd-*)는 일기 상세 페이지와 공유
import "../features/diary/styles/diary-detail.css";
import "../features/notification/styles/notifications.css";

function describe(item: AppNotification): {
  icon: ReactNode;
  text: string;
  hint: string;
} {
  const who = `@${item.senderNickname ?? "누군가"}`;

  switch (item.type) {
    case "ROOM_INVITE":
      return {
        icon: <Mail size={18} aria-hidden="true" />,
        text: `${who}님이 그림방에 초대했어요`,
        hint: "눌러서 참여하기",
      };

    case "FOLLOW":
      return {
        icon: <UserPlus size={18} aria-hidden="true" />,
        text: `${who}님이 회원님을 팔로우했어요`,
        hint: "",
      };

    case "COMMENT":
      return {
        icon: <MessageCircle size={18} aria-hidden="true" />,
        text: `${who}님이 댓글을 남겼어요`,
        hint: "눌러서 일기 보기",
      };

    case "LIKE":
      return {
        icon: <Heart size={18} aria-hidden="true" />,
        text: `${who}님이 일기에 좋아요를 눌렀어요`,
        hint: "눌러서 일기 보기",
      };

    default:
      return { icon: <Bell size={18} aria-hidden="true" />, text: "새 알림이 있어요", hint: "" };
  }
}

// 알림을 눌렀을 때 이동할 주소 (없으면 이동하지 않음)
function getDestination(item: AppNotification): string | null {
  if (item.targetId === null) return null;

  switch (item.type) {
    case "ROOM_INVITE":
      return `/room/${item.targetId}?join=true`;

    case "COMMENT":
    case "LIKE":
      return `/diary/${item.targetId}`;

    default:
      return null;
  }
}

export default function NotificationsPage() {
  const navigate = useNavigate();

  const [items, setItems] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [markingAll, setMarkingAll] = useState(false);

  useEffect(() => {
    let cancelled = false;

    getNotifications()
      .then((list) => {
        if (!cancelled) setItems(list);
      })
      .catch((e) => {
        if (!cancelled) {
          setError(
            e instanceof Error ? e.message : "알림을 불러오지 못했어요.",
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const unreadCount = items.filter((item) => !item.isRead).length;

  const handleOpen = (item: AppNotification) => {
    if (!item.isRead) {
      // 화면은 먼저 읽음 처리, 서버 요청은 뒤에서
      setItems((prev) =>
        prev.map((n) =>
          n.notificationId === item.notificationId ? { ...n, isRead: true } : n,
        ),
      );

      markNotificationRead(item.notificationId).catch((e) =>
        console.error("읽음 처리 실패:", e),
      );
    }

    const destination = getDestination(item);

    if (destination) {
      navigate(destination);
    }
  };

  const handleMarkAll = async () => {
    if (markingAll || unreadCount === 0) return;

    try {
      setMarkingAll(true);

      await markAllNotificationsRead();

      setItems((prev) => prev.map((item) => ({ ...item, isRead: true })));
    } catch (e) {
      setError(e instanceof Error ? e.message : "처리에 실패했어요.");
    } finally {
      setMarkingAll(false);
    }
  };

  const renderBody = () => {
    if (loading) {
      return <div className="dd-state">불러오는 중...</div>;
    }

    if (items.length === 0) {
      return (
        <div className="dd-state">
          {error ? error : "아직 알림이 없어요."}
        </div>
      );
    }

    return (
      <>
        <div className="nt-toolbar">
          <div className="dd-section-label">
            읽지 않은 알림 {unreadCount}개
          </div>

          <button
            type="button"
            className="dd-link"
            onClick={handleMarkAll}
            disabled={markingAll || unreadCount === 0}
          >
            모두 읽음 처리
          </button>
        </div>

        <ul className="nt-list">
          {items.map((item) => {
            const { icon, text, hint } = describe(item);

            return (
              <li key={item.notificationId}>
                <button
                  type="button"
                  className={`nt-item ${item.isRead ? "" : "unread"}`}
                  onClick={() => handleOpen(item)}
                >
                  <span className="nt-icon">{icon}</span>

                  <span className="nt-text">
                    <strong>{text}</strong>

                    <small>
                      {formatDateTime(item.createdAt)}
                      {hint ? `  ${hint}` : ""}
                    </small>
                  </span>

                  {!item.isRead && <span className="nt-dot" />}
                </button>
              </li>
            );
          })}
        </ul>

        {error && <p className="dd-error">{error}</p>}
      </>
    );
  };

  return (
    <main className="dd-page">
      <header className="dd-topbar">
        <button
          type="button"
          className="icon-btn"
          onClick={() => navigate("/")}
          aria-label="홈으로"
        >
          <ArrowLeft size={22} aria-hidden="true" />
        </button>

        <h1>알림</h1>
      </header>

      <div className="dd-body">{renderBody()}</div>
    </main>
  );
}
