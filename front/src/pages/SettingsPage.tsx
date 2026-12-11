import { ArrowLeft } from "lucide-react";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

import { ApiError } from "../api/client";
import { logout } from "../features/auth/services/authService";
import { useAuthStore } from "../features/auth/store/authStore";
import { getMyProfile } from "../features/profile/services/profileService";
import { deleteAccount } from "../features/settings/services/settingsService";
import type { ProfileUser } from "../features/profile/types/profile";

import "../features/diary/styles/diary-detail.css";
import "../features/settings/styles/settings.css";

const WITHDRAW_PHRASE = "탈퇴";

function toMessage(error: unknown) {
  if (error instanceof ApiError && error.status === 404) {
    return "이미 탈퇴했거나 찾을 수 없는 계정이에요.";
  }

  return error instanceof Error ? error.message : "요청에 실패했습니다.";
}

export default function SettingsPage() {
  const navigate = useNavigate();

  const refreshToken = useAuthStore((state) => state.refreshToken);
  const clearAuth = useAuthStore((state) => state.logout);

  const [me, setMe] = useState<ProfileUser | null>(null);
  const [loadError, setLoadError] = useState("");

  const [showWithdraw, setShowWithdraw] = useState(false);
  const [phrase, setPhrase] = useState("");
  const [withdrawing, setWithdrawing] = useState(false);
  const [withdrawError, setWithdrawError] = useState("");

  useEffect(() => {
    let cancelled = false;

    getMyProfile()
      .then((profile) => {
        if (!cancelled) setMe(profile);
      })
      .catch((e) => {
        if (!cancelled) setLoadError(toMessage(e));
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const handleLogout = async () => {
    if (!window.confirm("로그아웃 하시겠어요?")) return;

    try {
      if (refreshToken) await logout(refreshToken);
    } catch (e) {
      console.error("로그아웃 API 요청 실패:", e);
    } finally {
      clearAuth();
      navigate("/");
    }
  };

  const handleWithdraw = async () => {
    // 실수 방지: "탈퇴"를 정확히 입력해야만 진행
    if (phrase.trim() !== WITHDRAW_PHRASE || withdrawing) return;

    setWithdrawing(true);
    setWithdrawError("");

    try {
      await deleteAccount();

      // 서버에서 refreshToken이 이미 폐기됨 → 로그아웃 API는 부르지 않고 로컬만 정리
      clearAuth();
      navigate("/", { replace: true });
    } catch (e) {
      setWithdrawError(toMessage(e));
      setWithdrawing(false);
    }
  };

  const canWithdraw = phrase.trim() === WITHDRAW_PHRASE && !withdrawing;

  return (
    <main className="dd-page">
      <header className="dd-topbar">
        <button
          type="button"
          className="icon-btn"
          onClick={() => navigate(-1)}
          aria-label="뒤로 가기"
        >
          <ArrowLeft size={22} aria-hidden="true" />
        </button>

        <h1>설정</h1>
      </header>

      <div className="dd-body">
        {/* 계정 정보 */}
        <section className="st-section">
          <h2>계정 정보</h2>

          {loadError ? (
            <p className="dd-error">{loadError}</p>
          ) : !me ? (
            <div className="skeleton" style={{ height: 56 }} />
          ) : (
            <div className="st-account">
              <span className="avatar" aria-hidden="true">
                {me.profileImageUrl ? (
                  <img src={me.profileImageUrl} alt="" />
                ) : (
                  me.nickname.slice(0, 1)
                )}
              </span>

              <div>
                <strong>{me.nickname}</strong>
                {me.email && <span>{me.email}</span>}
              </div>
            </div>
          )}

          <div className="st-row">
            <p>닉네임과 소개글은 프로필에서 바꿀 수 있어요.</p>
            <button
              type="button"
              className="st-btn"
              onClick={() => navigate("/profile")}
            >
              프로필로
            </button>
          </div>
        </section>

        {/* 로그아웃 */}
        <section className="st-section">
          <h2>로그아웃</h2>
          <div className="st-row">
            <p>이 기기에서 로그아웃해요.</p>
            <button type="button" className="st-btn" onClick={handleLogout}>
              로그아웃
            </button>
          </div>
        </section>

        {/* 회원 탈퇴 */}
        <section className="st-section st-danger-zone">
          <h2>회원 탈퇴</h2>

          {!showWithdraw ? (
            <div className="st-row">
              <p>탈퇴하면 바로 로그아웃되고 다시 로그인할 수 없어요.</p>
              <button
                type="button"
                className="st-btn danger"
                onClick={() => setShowWithdraw(true)}
              >
                회원 탈퇴
              </button>
            </div>
          ) : (
            <div className="st-confirm">
              <label htmlFor="withdraw-phrase">
                정말 탈퇴하시려면 아래 입력창에{" "}
                <strong>{WITHDRAW_PHRASE}</strong>라고 입력해 주세요.
              </label>

              <input
                id="withdraw-phrase"
                type="text"
                value={phrase}
                placeholder={WITHDRAW_PHRASE}
                autoComplete="off"
                disabled={withdrawing}
                onChange={(e) => setPhrase(e.target.value)}
              />

              {withdrawError && <p className="dd-error">{withdrawError}</p>}

              <div className="st-confirm-actions">
                <button
                  type="button"
                  className="st-btn"
                  disabled={withdrawing}
                  onClick={() => {
                    setShowWithdraw(false);
                    setPhrase("");
                    setWithdrawError("");
                  }}
                >
                  취소
                </button>
                <button
                  type="button"
                  className="st-btn danger"
                  disabled={!canWithdraw}
                  onClick={handleWithdraw}
                >
                  {withdrawing ? "처리 중..." : "탈퇴하기"}
                </button>
              </div>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
