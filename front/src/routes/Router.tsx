import { BrowserRouter, Routes, Route } from "react-router-dom";

import HomePage from "../pages/HomePage";
import CanvasPage from "../pages/CanvasPage";
import LoginPage from "../pages/LoginPage";
import SignupPage from "../pages/SignupPage";
import ProfilePage from "../pages/ProfilePage";
import RoomPage from "../pages/RoomPage";
import DiaryDetailPage from "../pages/DiaryDetailPage";
import NotificationsPage from "../pages/NotificationsPage";
import SettingsPage from "../pages/SettingsPage";
import MoodTrackerPage from "../pages/MoodTrackerPage";

import ProtectedRoute from "./ProtectedRoute";
import PublicRoute from "./PublicRoute";

export default function Router() {
  return (
    <BrowserRouter basename="/drawing-diary-frontend/">
      <Routes>
        {/* 로그인하지 않아도 접근 가능한 페이지 */}
        <Route element={<PublicRoute />}>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/signup" element={<SignupPage />} />
        </Route>

        {/* 로그인해야 접근 가능한 페이지 */}
        <Route element={<ProtectedRoute />}>
          <Route path="/" element={<HomePage />} />
          <Route path="/popular" element={<HomePage />} />
          <Route path="/ranking" element={<HomePage />} />

          {/* 그림방 */}
          <Route path="/room/:roomId" element={<RoomPage />} />

          {/* 그림 캔버스 */}
          <Route path="/canvas/:roomId" element={<CanvasPage />} />

          {/* 일기 상세 */}
          <Route path="/diary/:diaryId" element={<DiaryDetailPage />} />

          {/* 알림 */}
          <Route path="/notifications" element={<NotificationsPage />} />

          {/* 무드 트래커 */}
          <Route path="/mood" element={<MoodTrackerPage />} />

          {/* 설정 */}
          <Route path="/settings" element={<SettingsPage />} />

          {/* 프로필 (내 것 / 다른 사람) */}
          <Route path="/profile" element={<ProfilePage />} />
          <Route path="/users/:userId" element={<ProfilePage />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
