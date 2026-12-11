import { ArrowLeft } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";

import { ApiError } from "../api/client";
import { useAuthStore } from "../features/auth/store/authStore";

import ProfileMini from "../features/profile/components/ProfileMini";
import DiaryPage from "../features/profile/components/DiaryPage";
import DiaryNavigator from "../features/profile/components/DiaryNavigator";
import DiaryCalendar from "../features/profile/components/DiaryCalendar";
import CategoryPanel from "../features/profile/components/CategoryPanel";
import FollowListDialog from "../features/profile/components/FollowListDialog";
import ProfileEditDialog from "../features/profile/components/ProfileEditDialog";

import {
  createCategory,
  deleteCategory,
  followUser,
  getMyCategories,
  getMyDiaries,
  getMyProfile,
  getUserDiaries,
  getUserProfile,
  unfollowUser,
  updateCategory,
} from "../features/profile/services/profileService";

import type {
  Category,
  Diary,
  ProfileUser,
} from "../features/profile/types/profile";

import "../features/profile/styles/profile.css";

type Dialog = "followers" | "followings" | "edit" | null;

// 일기에 붙은 카테고리를 중복 없이 추출 (타인 프로필 / 카테고리 API 실패 시 사용)
function deriveCategories(diaries: Diary[]): Category[] {
  const map = new Map<number, Category>();

  diaries.forEach((diary) => {
    if (diary.categoryId != null && diary.categoryName) {
      map.set(diary.categoryId, {
        id: diary.categoryId,
        name: diary.categoryName,
      });
    }
  });

  return Array.from(map.values());
}

// ========================================
// 라우트 래퍼: 보는 사람이 바뀌면 상태를 새로 시작
// ========================================

export default function ProfilePage() {
  const { userId } = useParams<{ userId: string }>();

  return <ProfileContent key={userId ?? "me"} userParam={userId} />;
}

// ========================================
// 실제 화면
// ========================================

function ProfileContent({ userParam }: { userParam: string | undefined }) {
  const navigate = useNavigate();

  const myUserId = useAuthStore((state) => state.userId);

  const targetUserId = userParam !== undefined ? Number(userParam) : myUserId;

  const invalidTarget =
    targetUserId === null ||
    !Number.isInteger(targetUserId) ||
    targetUserId <= 0;

  const isMe = !invalidTarget && targetUserId === myUserId;

  const [user, setUser] = useState<ProfileUser | null>(null);
  const [diaries, setDiaries] = useState<Diary[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);

  const [loading, setLoading] = useState(!invalidTarget);
  const [errorMessage, setErrorMessage] = useState(
    invalidTarget ? "잘못된 주소예요." : "",
  );

  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedCategory, setSelectedCategory] = useState<number | null>(null);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);

  const [followBusy, setFollowBusy] = useState(false);
  const [dialog, setDialog] = useState<Dialog>(null);

  // ========================================
  // 프로필 / 일기 / 카테고리 조회
  // ========================================

  useEffect(() => {
    if (invalidTarget || targetUserId === null) return;

    let cancelled = false;

    const fetchProfile = async () => {
      try {
        if (isMe) {
          const [profileData, diaryData, categoryData] = await Promise.all([
            getMyProfile(),
            getMyDiaries(),
            // 카테고리 API 실패 시 일기에서 추출해 대체
            getMyCategories().catch(() => null),
          ]);

          if (cancelled) return;

          setUser(profileData);
          setDiaries(diaryData);
          setCategories(categoryData ?? deriveCategories(diaryData));
        } else {
          const [profileData, diaryData] = await Promise.all([
            getUserProfile(targetUserId),
            getUserDiaries(targetUserId),
          ]);

          if (cancelled) return;

          setUser(profileData);
          setDiaries(diaryData);
          setCategories(deriveCategories(diaryData));
        }
      } catch (error) {
        if (cancelled) return;

        console.error("프로필 조회 실패:", error);

        setErrorMessage(
          error instanceof ApiError && error.status === 404
            ? "존재하지 않거나 탈퇴한 사용자예요."
            : "프로필을 불러올 수 없습니다.",
        );
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    fetchProfile();

    return () => {
      cancelled = true;
    };
  }, [invalidTarget, targetUserId, isMe]);

  // ========================================
  // 일기 목록 / 이동
  // ========================================

  const filteredDiaries = useMemo(() => {
    if (selectedCategory === null) {
      return diaries;
    }

    return diaries.filter((diary) => diary.categoryId === selectedCategory);
  }, [diaries, selectedCategory]);

  const currentDiary = filteredDiaries[currentIndex] ?? null;

  const handlePrevious = () => {
    if (filteredDiaries.length === 0) return;

    setCurrentIndex((prev) =>
      prev <= 0 ? filteredDiaries.length - 1 : prev - 1,
    );
  };

  const handleNext = () => {
    if (filteredDiaries.length === 0) return;

    setCurrentIndex((prev) =>
      prev >= filteredDiaries.length - 1 ? 0 : prev + 1,
    );
  };

  const handleCategoryChange = (categoryId: number | null) => {
    setSelectedCategory(categoryId);
    setCurrentIndex(0);
    setSelectedDate(null);
  };

  const handleDateSelect = (date: string) => {
    setSelectedDate(date);

    const index = filteredDiaries.findIndex(
      (diary) => diary.createdAt.slice(0, 10) === date,
    );

    if (index !== -1) {
      setCurrentIndex(index);
    }
  };

  // ========================================
  // 팔로우 / 언팔로우
  // ========================================

  const handleToggleFollow = async () => {
    if (!user || followBusy || isMe) return;

    const willFollow = !user.isFollowing;

    try {
      setFollowBusy(true);

      if (willFollow) {
        await followUser(user.id);
      } else {
        await unfollowUser(user.id);
      }

      setUser((prev) =>
        prev
          ? {
              ...prev,
              isFollowing: willFollow,
              followerCount: Math.max(
                0,
                (prev.followerCount ?? 0) + (willFollow ? 1 : -1),
              ),
            }
          : prev,
      );
    } catch (error) {
      alert(error instanceof Error ? error.message : "요청에 실패했어요.");

      // 서버 상태와 어긋났을 수 있으니 다시 조회
      getUserProfile(user.id)
        .then(setUser)
        .catch(() => undefined);
    } finally {
      setFollowBusy(false);
    }
  };

  // ========================================
  // 카테고리 편집 (내 프로필)
  // ========================================

  const handleCreateCategory = async (name: string) => {
    const created = await createCategory(name);

    setCategories((prev) => [...prev, created]);
  };

  const handleRenameCategory = async (categoryId: number, name: string) => {
    await updateCategory(categoryId, name);

    setCategories((prev) =>
      prev.map((category) =>
        category.id === categoryId ? { ...category, name } : category,
      ),
    );

    setDiaries((prev) =>
      prev.map((diary) =>
        diary.categoryId === categoryId
          ? { ...diary, categoryName: name }
          : diary,
      ),
    );
  };

  const handleDeleteCategory = async (categoryId: number) => {
    await deleteCategory(categoryId);

    setCategories((prev) =>
      prev.filter((category) => category.id !== categoryId),
    );

    // 서버처럼 일기는 남기고 카테고리만 비움
    setDiaries((prev) =>
      prev.map((diary) =>
        diary.categoryId === categoryId
          ? { ...diary, categoryId: undefined, categoryName: undefined }
          : diary,
      ),
    );

    if (selectedCategory === categoryId) {
      handleCategoryChange(null);
    }
  };

  // ========================================
  // 렌더링
  // ========================================

  if (loading) {
    return (
      <main className="profile-page">
        <div className="profile-window">
          <div className="profile-state">
            <span>불러오는 중...</span>
          </div>
        </div>
      </main>
    );
  }

  if (!user) {
    return (
      <main className="profile-page">
        <div className="profile-window">
          <div className="profile-state">
            <span>{errorMessage || "프로필을 불러올 수 없습니다."}</span>

            <button
              type="button"
              className="pf-button"
              onClick={() => navigate(-1)}
            >
              돌아가기
            </button>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="profile-page">
      <div className="profile-window">
        <header className="profile-topbar">
          <button
            type="button"
            className="icon-btn"
            onClick={() => navigate(-1)}
            aria-label="뒤로 가기"
          >
            <ArrowLeft size={22} aria-hidden="true" />
          </button>

          <h1>{isMe ? "내 일기장" : `${user.nickname}님의 일기장`}</h1>

          <span className="profile-topbar-count">
            일기 {filteredDiaries.length}
          </span>
        </header>

        <div className="profile-layout">
          {/* LEFT */}
          <aside className="profile-left">
            <ProfileMini
              user={user}
              isMe={isMe}
              followBusy={followBusy}
              onToggleFollow={handleToggleFollow}
              onEdit={() => setDialog("edit")}
              onShowFollowers={() => setDialog("followers")}
              onShowFollowings={() => setDialog("followings")}
            />
          </aside>

          {/* CENTER */}
          <section className="profile-center">
            <div className="diary-book">
              <DiaryPage diary={currentDiary} />

              <DiaryNavigator
                currentIndex={currentIndex}
                totalCount={filteredDiaries.length}
                onPrevious={handlePrevious}
                onNext={handleNext}
              />

              {currentDiary && (
                <div className="pf-detail-link">
                  <button
                    type="button"
                    onClick={() => navigate(`/diary/${currentDiary.id}`)}
                  >
                    상세 보기
                  </button>
                </div>
              )}
            </div>
          </section>

          {/* RIGHT */}
          <aside className="profile-right">
            <DiaryCalendar
              diaries={filteredDiaries}
              selectedDate={selectedDate}
              onSelectDate={handleDateSelect}
            />

            <CategoryPanel
              categories={categories}
              selectedCategory={selectedCategory}
              onSelectCategory={handleCategoryChange}
              editable={isMe}
              onCreate={handleCreateCategory}
              onRename={handleRenameCategory}
              onDelete={handleDeleteCategory}
            />
          </aside>
        </div>
      </div>

      {(dialog === "followers" || dialog === "followings") && (
        <FollowListDialog
          userId={user.id}
          mode={dialog}
          onSelectUser={(id) => {
            setDialog(null);
            navigate(id === myUserId ? "/profile" : `/users/${id}`);
          }}
          onClose={() => setDialog(null)}
        />
      )}

      {dialog === "edit" && isMe && (
        <ProfileEditDialog
          user={user}
          onSaved={(result) =>
            setUser((prev) => (prev ? { ...prev, ...result } : prev))
          }
          onClose={() => setDialog(null)}
        />
      )}
    </main>
  );
}
