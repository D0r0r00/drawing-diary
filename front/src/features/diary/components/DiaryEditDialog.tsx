import { X } from "lucide-react";
import { useState } from "react";
import type { KeyboardEvent } from "react";
import TagSuggestions from "../../search/components/TagSuggestions";

import "../../canvas/styles/dialogs.css";
import type { DiaryDetail, Visibility } from "../types/diary";
import type { UpdateDiaryPayload } from "../services/diaryDetailService";

interface DiaryEditDialogProps {
  diary: DiaryDetail;
  submitting: boolean;
  error: string;
  onCancel: () => void;
  onSave: (patch: UpdateDiaryPayload) => void;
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

function withTag(list: string[], raw: string): string[] {
  const name = raw.replace(/^#+/, "").trim().slice(0, MAX_TAG_LENGTH);
  if (!name) return list;
  if (list.length >= MAX_TAGS) return list;
  if (list.some((t) => t.toLowerCase() === name.toLowerCase())) return list;
  return [...list, name];
}

export default function DiaryEditDialog({
  diary,
  submitting,
  error,
  onCancel,
  onSave,
}: DiaryEditDialogProps) {
  const [title, setTitle] = useState(diary.title);
  const [content, setContent] = useState(diary.content);
  const [visibility, setVisibility] = useState<Visibility>(diary.visibility);
  const [tags, setTags] = useState<string[]>(diary.tags.map((t) => t.name));
  const [tagInput, setTagInput] = useState("");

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
    if (e.nativeEvent.isComposing) return; // 한글 조합 중 Enter 무시
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      commitTagInput();
    }
    if (e.key === "Backspace" && !tagInput && tags.length > 0) {
      setTags((prev) => prev.slice(0, -1));
    }
  };

  const canSave = title.trim().length > 0 && !submitting;

  const handleSave = () => {
    if (!canSave) return;
    onSave({
      title: title.trim(),
      textContent: content,
      visibility,
      tags: commitTagInput(),
    });
  };

  return (
    <div
      className="pd-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="일기 수정"
    >
      <div className="pd-dialog">
        <header className="pd-header">
          <span>일기 수정</span>
        </header>

        <div className="pd-body">
          <div className="pd-label">제목</div>
          <input
            type="text"
            className="pd-select"
            value={title}
            maxLength={100}
            onChange={(e) => setTitle(e.target.value)}
            disabled={submitting}
          />

          <div className="pd-label">내용</div>
          <textarea
            className="pd-textarea"
            rows={6}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            disabled={submitting}
          />

          <div className="pd-label">공개 범위</div>
          <div className="pd-radio-group">
            {VISIBILITY_OPTIONS.map((option) => (
              <label
                key={option.value}
                className={`pd-radio ${visibility === option.value ? "selected" : ""}`}
              >
                <input
                  type="radio"
                  name="edit-visibility"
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
                    setTags((prev) => prev.filter((t) => t !== tag))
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
            onClick={handleSave}
            disabled={!canSave}
          >
            {submitting ? "저장 중..." : "저장"}
          </button>
        </footer>
      </div>
    </div>
  );
}
