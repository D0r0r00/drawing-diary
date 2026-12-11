import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Heart } from "lucide-react";

import { ApiError } from "../api/client";
import { useAuthStore } from "../features/auth/store/authStore";
import AiScorePanel from "../features/diary/components/AiScorePanel";
import DiaryEditDialog from "../features/diary/components/DiaryEditDialog";
import ManuscriptText from "../features/diary/components/ManuscriptText";
import MoodPanel from "../features/diary/components/MoodPanel";
import ShortsPanel from "../features/diary/components/ShortsPanel";

import {
  createComment,
  deleteComment,
  deleteDiary,
  getComments,
  getDiary,
  getLikes,
  getMyDiaryIds,
  likeDiary,
  unlikeDiary,
  updateComment,
  updateDiary,
} from "../features/diary/services/diaryDetailService";
import type { UpdateDiaryPayload } from "../features/diary/services/diaryDetailService";

import {
  formatDate,
  formatDateTime,
  VISIBILITY_LABEL,
} from "../features/diary/utils/format";

import type {
  DiaryComment,
  DiaryDetail,
  LikeUser,
} from "../features/diary/types/diary";

import "../features/diary/styles/diary-detail.css";

const MAX_COMMENT_LENGTH = 1000;

function toMessage(error: unknown) {
  if (error instanceof ApiError) {
    if (error.status === 404) return "일기를 찾을 수 없어요.";
    if (error.status === 403) return "이 일기를 볼 수 있는 권한이 없어요.";
  }

  return error instanceof Error ? error.message : "요청에 실패했습니다.";
}

export default function DiaryDetailPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const author = (
    location.state as {
      author?: {
        userId: number;
        nickname: string;
        profileImageUrl: string | null;
      };
    } | null
  )?.author;

  const { diaryId } = useParams();
  const id = Number(diaryId);
  const invalidId = !Number.isInteger(id) || id <= 0;

  const myUserId = useAuthStore((state) => state.userId);

  const [diary, setDiary] = useState<DiaryDetail | null>(null);
  const [likes, setLikes] = useState<LikeUser[]>([]);
  const [comments, setComments] = useState<DiaryComment[]>([]);
  const [isCollaborator, setIsCollaborator] = useState(false);
  const [showEdit, setShowEdit] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editError, setEditError] = useState("");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");

  const [likeBusy, setLikeBusy] = useState(false);
  const [showLikers, setShowLikers] = useState(false);

  const [commentText, setCommentText] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const [editingId, setEditingId] = useState<number | null>(null);
  const [editText, setEditText] = useState("");

  const liked = likes.some((user) => user.userId === myUserId);

  // ========================================
  // 최초 조회
  // ========================================

  useEffect(() => {
    if (invalidId) return;

    let cancelled = false;

    Promise.all([
      getDiary(id),
      getLikes(id),
      getComments(id),
      getMyDiaryIds().catch(() => [] as number[]),
    ])
      .then(([diaryData, likeData, commentData, myDiaryIds]) => {
        if (cancelled) return;

        setDiary(diaryData);
        setLikes(likeData);
        setComments(commentData);
        setIsCollaborator(myDiaryIds.includes(id));
      })
      .catch((e) => {
        if (!cancelled) setError(toMessage(e));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [id, invalidId]);

  // ========================================
  // 좋아요
  // ========================================

  const handleToggleLike = async () => {
    if (likeBusy) return;

    setActionError("");

    try {
      setLikeBusy(true);

      if (liked) {
        await unlikeDiary(id);
      } else {
        await likeDiary(id);
      }

      // 목록으로 개수/내 상태를 함께 동기화
      setLikes(await getLikes(id));
    } catch (e) {
      setActionError(toMessage(e));
    } finally {
      setLikeBusy(false);
    }
  };

  // ========================================
  // 댓글
  // ========================================

  const handleSubmitComment = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    const content = commentText.trim();

    if (!content || submitting) return;

    setActionError("");

    try {
      setSubmitting(true);

      await createComment(id, content);

      // 작성 응답에는 닉네임이 없으므로 목록을 다시 불러옴
      setComments(await getComments(id));
      setCommentText("");
    } catch (e) {
      setActionError(toMessage(e));
    } finally {
      setSubmitting(false);
    }
  };

  const startEdit = (comment: DiaryComment) => {
    setEditingId(comment.id);
    setEditText(comment.content);
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditText("");
  };

  const handleSaveEdit = async (commentId: number) => {
    const content = editText.trim();

    if (!content) return;

    setActionError("");

    try {
      await updateComment(commentId, content);

      setComments((prev) =>
        prev.map((comment) =>
          comment.id === commentId ? { ...comment, content } : comment,
        ),
      );

      cancelEdit();
    } catch (e) {
      setActionError(toMessage(e));
    }
  };

  const handleDeleteComment = async (commentId: number) => {
    if (!window.confirm("댓글을 삭제할까요?")) return;

    setActionError("");

    try {
      await deleteComment(commentId);

      setComments((prev) => prev.filter((comment) => comment.id !== commentId));
    } catch (e) {
      setActionError(toMessage(e));
    }
  };

  // ========================================
  // 일기 수정 (협업자만)
  // ========================================

  const handleUpdateDiary = async (patch: UpdateDiaryPayload) => {
    setEditing(true);
    setEditError("");

    try {
      await updateDiary(id, patch);

      // PATCH 응답엔 태그 id가 없어서 상세를 다시 불러와 화면을 갱신
      const fresh = await getDiary(id);
      setDiary(fresh);
      setShowEdit(false);
    } catch (e) {
      setEditError(toMessage(e));
    } finally {
      setEditing(false);
    }
  };

  // ========================================
  // 일기 삭제 (협업자만)
  // ========================================

  const handleDeleteDiary = async () => {
    if (
      !window.confirm(
        "일기를 삭제할까요?\n댓글과 좋아요도 함께 삭제되고 되돌릴 수 없어요.",
      )
    ) {
      return;
    }

    setActionError("");

    try {
      await deleteDiary(id);

      navigate("/", { replace: true });
    } catch (e) {
      setActionError(toMessage(e));
    }
  };

  // ========================================
  // 렌더링
  // ========================================

  const renderBody = () => {
    if (invalidId) {
      return <div className="dd-state">잘못된 주소예요.</div>;
    }

    if (loading) {
      return <div className="dd-state">불러오는 중...</div>;
    }

    if (error || !diary) {
      return (
        <div className="dd-state">
          <p>{error || "일기를 불러오지 못했어요."}</p>

          <button
            type="button"
            className="dd-link"
            onClick={() => navigate(-1)}
          >
            돌아가기
          </button>
        </div>
      );
    }

    return (
      <>
        <article className="dd-paper">
          {author && author.userId > 0 && (
            <button
              type="button"
              className="dd-author"
              onClick={() => navigate(`/users/${author.userId}`)}
            >
              <span className="avatar" aria-hidden="true">
                {author.profileImageUrl ? (
                  <img src={author.profileImageUrl} alt="" />
                ) : (
                  author.nickname.slice(0, 1)
                )}
              </span>
              <strong>@{author.nickname}</strong>
            </button>
          )}

          <div className="dd-meta">
            <span>{formatDate(diary.createdAt)}</span>
            {diary.categoryName && (
              <span className="dd-category">#{diary.categoryName}</span>
            )}
            <span className="dd-visibility">
              {VISIBILITY_LABEL[diary.visibility] ?? diary.visibility}
            </span>
          </div>

          <h1 className="dd-title">{diary.title}</h1>

          <div className="dd-image">
            {diary.imageUrl ? (
              <img src={diary.imageUrl} alt={diary.title} />
            ) : (
              <div className="dd-image-empty">그림이 없는 일기예요</div>
            )}
          </div>

          <ManuscriptText text={diary.content} />

          {diary.tags.length > 0 && (
            <div className="dd-tags">
              {diary.tags.map((tag) => (
                <span key={tag.tagId}>#{tag.name}</span>
              ))}
            </div>
          )}

          <div className="dd-actions">
            <div className="dd-like-area">
              <button
                type="button"
                className={`dd-like-button ${liked ? "liked" : ""}`}
                onClick={handleToggleLike}
                disabled={likeBusy}
                aria-pressed={liked}
              >
                <Heart
                  size={20}
                  fill={liked ? "currentColor" : "none"}
                  aria-hidden="true"
                />
              </button>

              <button
                type="button"
                className="dd-link"
                onClick={() => setShowLikers((prev) => !prev)}
              >
                좋아요 {likes.length}
              </button>
            </div>

            {isCollaborator && (
              <div className="dd-owner-actions">
                <button
                  type="button"
                  className="dd-link"
                  onClick={() => {
                    setEditError("");
                    setShowEdit(true);
                  }}
                >
                  수정
                </button>
                <button
                  type="button"
                  className="dd-link dd-danger"
                  onClick={handleDeleteDiary}
                >
                  일기 삭제
                </button>
              </div>
            )}
          </div>

          {showLikers && (
            <div className="dd-likers">
              {likes.length === 0 ? (
                <span>아직 좋아요가 없어요.</span>
              ) : (
                likes.map((user) => (
                  <button
                    key={user.userId}
                    type="button"
                    className="dd-liker"
                    onClick={() => navigate(`/users/${user.userId}`)}
                  >
                    @{user.nickname}
                  </button>
                ))
              )}
            </div>
          )}
        </article>

        <AiScorePanel diaryId={id} canScore={isCollaborator} />

        <MoodPanel diary={diary} showTrackerLink={isCollaborator} />

        <ShortsPanel diary={diary} author={author?.nickname} />

        {showEdit && diary && (
          <DiaryEditDialog
            diary={diary}
            submitting={editing}
            error={editError}
            onCancel={() => setShowEdit(false)}
            onSave={handleUpdateDiary}
          />
        )}

        <section className="dd-comments">
          <div className="dd-section-label">댓글 {comments.length}</div>

          {comments.length === 0 ? (
            <div className="dd-empty">첫 댓글을 남겨보세요.</div>
          ) : (
            <ul className="dd-comment-list">
              {comments.map((comment) => {
                const isMine = comment.userId === myUserId;
                const isEditing = editingId === comment.id;

                return (
                  <li key={comment.id} className="dd-comment">
                    <div className="dd-comment-head">
                      <button
                        type="button"
                        className="dd-user-link"
                        onClick={() => navigate(`/users/${comment.userId}`)}
                      >
                        @{comment.nickname}
                      </button>

                      <span>{formatDateTime(comment.createdAt)}</span>
                    </div>

                    {isEditing ? (
                      <div className="dd-edit">
                        <textarea
                          value={editText}
                          maxLength={MAX_COMMENT_LENGTH}
                          onChange={(e) => setEditText(e.target.value)}
                        />

                        <div className="dd-comment-buttons">
                          <button
                            type="button"
                            className="dd-link"
                            onClick={() => handleSaveEdit(comment.id)}
                          >
                            저장
                          </button>

                          <button
                            type="button"
                            className="dd-link"
                            onClick={cancelEdit}
                          >
                            취소
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <p>{comment.content}</p>

                        {isMine && (
                          <div className="dd-comment-buttons">
                            <button
                              type="button"
                              className="dd-link"
                              onClick={() => startEdit(comment)}
                            >
                              수정
                            </button>

                            <button
                              type="button"
                              className="dd-link dd-danger"
                              onClick={() => handleDeleteComment(comment.id)}
                            >
                              삭제
                            </button>
                          </div>
                        )}
                      </>
                    )}
                  </li>
                );
              })}
            </ul>
          )}

          <form className="dd-comment-form" onSubmit={handleSubmitComment}>
            <textarea
              placeholder="댓글을 입력해주세요"
              value={commentText}
              maxLength={MAX_COMMENT_LENGTH}
              onChange={(e) => setCommentText(e.target.value)}
              disabled={submitting}
            />

            <div className="dd-form-footer">
              <small>
                {commentText.length} / {MAX_COMMENT_LENGTH}
              </small>

              <button
                type="submit"
                className="dd-submit"
                disabled={submitting || !commentText.trim()}
              >
                {submitting ? "등록 중..." : "댓글 등록"}
              </button>
            </div>
          </form>
        </section>

        {actionError && <p className="dd-error">{actionError}</p>}
      </>
    );
  };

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

        <h1>그림일기</h1>
      </header>

      <div className="dd-body">{renderBody()}</div>
    </main>
  );
}
