import { PenLine } from "lucide-react";
import { useState } from "react";
import type { FormEvent } from "react";
import { useNavigate } from "react-router-dom";

import { signup } from "../features/auth/services/authService";

import "../features/auth/styles/auth.css";

export default function SignupPage() {
  const navigate = useNavigate();

  const [loginId, setLoginId] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [nickname, setNickname] = useState("");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    setError("");

    if (!loginId.trim() || !password || !nickname.trim()) {
      setError("아이디, 비밀번호, 닉네임을 입력해주세요.");
      return;
    }

    try {
      setLoading(true);

      await signup({
        loginId: loginId.trim(),
        email: email.trim() || undefined,
        password,
        nickname: nickname.trim(),
      });

      alert("회원가입이 완료되었습니다.");

      navigate("/login");
    } catch (error) {
      console.error(error);

      setError(
        error instanceof Error ? error.message : "회원가입에 실패했습니다.",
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

        <h1>계정 만들기</h1>
        <p className="auth-lead">나만의 그림일기를 함께 시작해요.</p>

        <form onSubmit={handleSubmit} className="auth-form">
          <label className="auth-field">
            <span>아이디</span>
            <input
              type="text"
              placeholder="사용할 아이디를 입력해주세요"
              value={loginId}
              onChange={(e) => setLoginId(e.target.value)}
              disabled={loading}
              autoComplete="username"
            />
          </label>

          <label className="auth-field">
            <span>
              이메일 <em>선택</em>
            </span>
            <input
              type="email"
              placeholder="이메일을 입력해주세요"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={loading}
              autoComplete="email"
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
              autoComplete="new-password"
            />
          </label>

          <label className="auth-field">
            <span>닉네임</span>
            <input
              type="text"
              placeholder="사용할 닉네임을 입력해주세요"
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              disabled={loading}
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
            {loading ? "가입 중..." : "계정 만들기"}
          </button>
        </form>

        <div className="auth-signup">
          <span>이미 계정이 있나요?</span>
          <button
            type="button"
            onClick={() => navigate("/login")}
            disabled={loading}
          >
            로그인
          </button>
        </div>
      </section>
    </main>
  );
}
