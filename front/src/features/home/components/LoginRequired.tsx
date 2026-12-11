import { useNavigate } from "react-router-dom";

export default function LoginRequired() {
  const navigate = useNavigate();

  return (
    <div className="login-required">
      <h2>로그인이 필요해요</h2>
      <p>팔로우한 친구들의 그림일기를 보려면 로그인해주세요.</p>
      <button
        type="button"
        onClick={() => navigate("/login")}
        className="login-button"
      >
        로그인하기
      </button>
    </div>
  );
}
