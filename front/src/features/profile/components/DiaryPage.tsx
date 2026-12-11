import { ImageOff } from "lucide-react";
import type { Diary } from "../types/profile";

interface DiaryPageProps {
  diary: Diary | null;
}

const VISIBILITY_LABEL = {
  PUBLIC: "전체 공개",
  FOLLOWERS_ONLY: "팔로워 공개",
  PRIVATE: "나만 보기",
} as const;

export default function DiaryPage({ diary }: DiaryPageProps) {
  if (!diary) {
    return (
      <article className="diary-page diary-page-empty">
        <div className="diary-empty-content">
          <strong>아직 작성된 일기가 없어요</strong>
          <p>첫 그림일기를 남기면 여기에 나타나요.</p>
        </div>
      </article>
    );
  }

  const formattedDate = new Date(diary.createdAt).toLocaleDateString("ko-KR", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  return (
    <article className="diary-page">
      <div className="diary-meta">
        <span className="diary-date">{formattedDate}</span>

        {diary.categoryName && (
          <span className="diary-category">#{diary.categoryName}</span>
        )}

        {diary.visibility && (
          <span className="diary-visibility">
            {VISIBILITY_LABEL[diary.visibility]}
          </span>
        )}
      </div>

      <h1 className="diary-title">{diary.title}</h1>

      {diary.imageUrl ? (
        <div className="diary-image-wrapper">
          <img src={diary.imageUrl} alt={diary.title} className="diary-image" />
        </div>
      ) : (
        <div className="diary-image-placeholder">
          <ImageOff size={22} aria-hidden="true" />
          <small>그림이 없는 일기예요</small>
        </div>
      )}

      <div className="diary-content">
        {diary.content ? (
          <p>{diary.content}</p>
        ) : (
          <p className="diary-content-empty">아직 작성된 내용이 없습니다.</p>
        )}
      </div>
    </article>
  );
}
