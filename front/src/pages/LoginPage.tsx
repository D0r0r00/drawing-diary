import { PenLine } from "lucide-react";
import { useState } from "react";
import type { FormEvent } from "react";
import { useNavigate } from "react-router-dom";

import { login } from "../features/auth/services/authService";
import { useAuthStore } from "../features/auth/store/authStore";

import "../features/auth/styles/auth.css";

export default function LoginPage() {
  const navigate = useNavigate();

  const loginUser = useAuthStore((state) => state.login);

  const [loginId, setLoginId] = useState("");
  const [password, setPassword] = useState("");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    setError("");

    if (!loginId.trim() || !password) {
      setError("아이디와 비밀번호를 입력해주세요.");
      return;
    }

    try {
      setLoading(true);

      const response = await login({
        loginId: loginId.trim(),
        password,
      });

      loginUser(response.accessToken, response.refreshToken, response.userId);

      navigate("/", { replace: true });
    } catch (error) {
      console.error(error);

      setError(
        error instanceof Error ? error.message : "로그인에 실패했습니다.",
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="auth-page">
      <section className="auth-card">
        <div className="auth-brand">
          <span className="auth-logo-mark">
            <PenLine size={18} aria-hidden="true" />
          </span>
          <span>drawing diary</span>
        </div>

        <h1>다시 만나서 반가워요</h1>
        <p className="auth-lead">로그인하고 오늘의 그림일기를 시작해요.</p>

        <form onSubmit={handleSubmit} className="auth-form">
          <label className="auth-field">
            <span>아이디</span>
            <input
              type="text"
              placeholder="아이디를 입력해주세요"
              value={loginId}
              onChange={(e) => setLoginId(e.target.value)}
              disabled={loading}
              autoComplete="username"
            />
          </label>

          <label className="auth-field">
            <span>비밀번호</span>
            <input
              type="password"
              placeholder="비밀번호를 입력해주세요"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={loading}
              autoComplete="current-password"
            />
          </label>

          {error && (
            <p className="auth-error" role="alert">
              {error}
            </p>
          )}

          <button
            type="submit"
            className="auth-submit-button"
            disabled={loading}
          >
            {loading ? "로그인 중..." : "로그인"}
          </button>
        </form>

        <div className="auth-signup">
          <span>아직 계정이 없나요?</span>
          <button
            type="button"
            onClick={() => navigate("/signup")}
            disabled={loading}
          >
            회원가입
          </button>
        </div>
      </section>
    </main>
  );
}
