import { X } from "lucide-react";
import { useEffect, useState } from "react";
import type { KeyboardEvent } from "react";
import TagSuggestions from "../../search/components/TagSuggestions";

import { getMyCategories } from "../services/publishService";

import type { CategoryOption, Visibility } from "../services/publishService";

export interface PublishOptions {
  visibility: Visibility;
  categoryId: number | null;
  tags: string[];
}

interface PublishDialogProps {
  submitting: boolean;
  error: string;
  onCancel: () => void;
  onConfirm: (options: PublishOptions) => void;
}

const MAX_TAGS = 10;
const MAX_TAG_LENGTH = 50;

const VISIBILITY_OPTIONS: {
  value: Visibility;
  label: string;
  description: string;
}[] = [
  {
    value: "PUBLIC",
    label: "공개",
    description: "누구나 볼 수 있고 탐색과 랭킹에 올라가요",
  },
  {
    value: "FOLLOWERS_ONLY",
    label: "팔로워 공개",
    description: "작성자를 팔로우한 사람만 볼 수 있어요",
  },
  {
    value: "PRIVATE",
    label: "비공개",
    description: "함께 그린 사람만 볼 수 있어요",
  },
];

// 태그 추가 규칙: # 제거, 50자 제한, 대소문자 무시 중복 제거, 최대 10개
function withTag(list: string[], raw: string): string[] {
  const name = raw.replace(/^#+/, "").trim().slice(0, MAX_TAG_LENGTH);

  if (!name) return list;
  if (list.length >= MAX_TAGS) return list;
  if (list.some((tag) => tag.toLowerCase() === name.toLowerCase())) return list;

  return [...list, name];
}

export default function PublishDialog({
  submitting,
  error,
  onCancel,
  onConfirm,
}: PublishDialogProps) {
  const [visibility, setVisibility] = useState<Visibility>("PUBLIC");

  const [categories, setCategories] = useState<CategoryOption[]>([]);
  const [categoryId, setCategoryId] = useState<number | null>(null);

  const [tags, setTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState("");

  useEffect(() => {
    let cancelled = false;

    getMyCategories()
      .then((list) => {
        if (!cancelled) setCategories(list);
      })
      .catch((e) => {
        // 카테고리는 선택 사항이라 실패해도 발행은 가능
        console.error("카테고리 조회 실패:", e);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const commitTagInput = () => {
    if (!tagInput) return tags;

    const next = withTag(tags, tagInput);

    setTags(next);
    setTagInput("");

    return next;
  };

  const pickSuggestion = (name: string) => {
    setTags((prev) => withTag(prev, name));
    setTagInput("");
  };

  const handleTagKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    // 한글 입력 중(조합 중) Enter는 무시해야 중복 입력이 안 생김
    if (e.nativeEvent.isComposing) return;

    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();

      commitTagInput();
    }

    if (e.key === "Backspace" && !tagInput && tags.length > 0) {
      setTags((prev) => prev.slice(0, -1));
    }
  };

  const handleConfirm = () => {
    if (submitting) return;

    onConfirm({
      visibility,
      categoryId,
      tags: commitTagInput(),
    });
  };

  return (
    <div
      className="pd-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="발행 설정"
    >
      <div className="pd-dialog">
        <header className="pd-header">
          <span>발행 설정</span>
        </header>

        <div className="pd-body">
          {/* 공개 범위 */}
          <div className="pd-label">공개 범위</div>

          <div className="pd-radio-group">
            {VISIBILITY_OPTIONS.map((option) => (
              <label
                key={option.value}
                className={`pd-radio ${
                  visibility === option.value ? "selected" : ""
                }`}
              >
                <input
                  type="radio"
                  name="visibility"
                  value={option.value}
                  checked={visibility === option.value}
                  onChange={() => setVisibility(option.value)}
                  disabled={submitting}
                />

                <span>
                  <strong>{option.label}</strong>
                  <small>{option.description}</small>
                </span>
              </label>
            ))}
          </div>

          {/* 카테고리 */}
          <div className="pd-label">카테고리</div>

          <select
            className="pd-select"
            value={categoryId ?? ""}
            onChange={(e) =>
              setCategoryId(e.target.value ? Number(e.target.value) : null)
            }
            disabled={submitting}
          >
            <option value="">카테고리 없음</option>

            {categories.map((category) => (
              <option key={category.categoryId} value={category.categoryId}>
                {category.name}
              </option>
            ))}
          </select>

          {/* 태그 */}
          <div className="pd-label">
            태그 {tags.length}/{MAX_TAGS}
          </div>

          <div className="pd-tag-box">
            {tags.map((tag) => (
              <span key={tag} className="pd-tag">
                #{tag}
                <button
                  type="button"
                  aria-label={`${tag} 삭제`}
                  onClick={() =>
                    setTags((prev) => prev.filter((item) => item !== tag))
                  }
                  disabled={submitting}
                >
                  <X size={14} aria-hidden="true" />
                </button>
              </span>
            ))}

            <input
              type="text"
              placeholder={
                tags.length >= MAX_TAGS
                  ? "태그는 최대 10개예요"
                  : "태그 입력 후 Enter"
              }
              value={tagInput}
              maxLength={MAX_TAG_LENGTH}
              onChange={(e) => setTagInput(e.target.value)}
              onKeyDown={handleTagKeyDown}
              onBlur={commitTagInput}
              disabled={submitting || tags.length >= MAX_TAGS}
            />
          </div>
          <TagSuggestions
            query={tagInput}
            selected={tags}
            disabled={submitting || tags.length >= MAX_TAGS}
            onPick={pickSuggestion}
          />

          {error && <p className="pd-error">{error}</p>}
        </div>

        <footer className="pd-footer">
          <button
            type="button"
            className="pd-button"
            onClick={onCancel}
            disabled={submitting}
          >
            취소
          </button>

          <button
            type="button"
            className="pd-button primary"
            onClick={handleConfirm}
            disabled={submitting}
          >
            {submitting ? "발행 중..." : "발행하기"}
          </button>
        </footer>
      </div>
    </div>
  );
}
