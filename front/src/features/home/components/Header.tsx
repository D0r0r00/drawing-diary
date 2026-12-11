import { Bell, Search, Settings } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { KeyboardEvent } from "react";
import { Link, useNavigate } from "react-router-dom";

import { useAuthStore } from "../../auth/store/authStore";
import { useDebouncedSearch } from "../../search/hooks/useDebouncedSearch";
import { searchUsers } from "../../search/services/searchService";

interface HeaderProps {
  unreadCount?: number;
}

// 상단 바: 모바일에서는 로고 + 알림/설정, 데스크톱에서는 사용자 검색 중심
export default function Header({ unreadCount = 0 }: HeaderProps) {
  const navigate = useNavigate();
  const myUserId = useAuthStore((state) => state.userId);

  const [keyword, setKeyword] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const boxRef = useRef<HTMLDivElement>(null);

  const { results, loading } = useDebouncedSearch(keyword, searchUsers);
  const hasKeyword = keyword.trim().length > 0;

  // 바깥 클릭 시 닫기
  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, []);

  const goToUser = (userId: number) => {
    setOpen(false);
    setKeyword("");
    setActive(-1);
    navigate(userId === myUserId ? "/profile" : `/users/${userId}`);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing) return; // 한글 조합 중 Enter 무시

    if (e.key === "Escape") {
      setOpen(false);
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
      setActive((i) => Math.min(i + 1, results.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter") {
      const target = results[active] ?? results[0];
      if (target) goToUser(target.userId);
    }
  };

  return (
    <header className="home-header">
      <Link to="/" className="home-header-brand">
        drawing diary
      </Link>

      <div className="home-search" ref={boxRef}>
        <Search size={16} aria-hidden="true" />
        <input
          type="search"
          placeholder="사용자 검색"
          aria-label="사용자 검색"
          value={keyword}
          autoComplete="off"
          onChange={(e) => {
            setKeyword(e.target.value);
            setActive(-1);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={handleKeyDown}
        />

        {open && hasKeyword && (
          <ul className="search-pop" role="listbox">
            {loading && results.length === 0 ? (
              <li className="search-pop-state">검색 중...</li>
            ) : results.length === 0 ? (
              <li className="search-pop-state">검색 결과가 없어요.</li>
            ) : (
              results.map((user, index) => (
                <li
                  key={user.userId}
                  role="option"
                  aria-selected={index === active}
                >
                  <button
                    type="button"
                    className={`search-pop-item ${index === active ? "active" : ""}`}
                    onMouseEnter={() => setActive(index)}
                    onClick={() => goToUser(user.userId)}
                  >
                    <span
                      className="avatar search-pop-avatar"
                      aria-hidden="true"
                    >
                      {user.profileImageUrl ? (
                        <img src={user.profileImageUrl} alt="" />
                      ) : (
                        user.nickname.slice(0, 1)
                      )}
                    </span>
                    <strong>@{user.nickname}</strong>
                  </button>
                </li>
              ))
            )}
          </ul>
        )}
      </div>

      <Link
        to="/notifications"
        className="icon-btn home-header-bell"
        aria-label={
          unreadCount > 0 ? `알림 (읽지 않음 ${unreadCount})` : "알림"
        }
      >
        <Bell size={20} aria-hidden="true" />
        {unreadCount > 0 && <span className="notification-dot" />}
      </Link>

      <Link
        to="/settings"
        className="icon-btn home-header-settings"
        aria-label="설정"
      >
        <Settings size={20} aria-hidden="true" />
      </Link>
    </header>
  );
}
