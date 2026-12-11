import { Check, Pencil, Plus, X } from "lucide-react";
import { useState } from "react";
import type { KeyboardEvent } from "react";

import type { Category } from "../types/profile";

interface CategoryPanelProps {
  categories: Category[];
  selectedCategory: number | null;
  onSelectCategory: (categoryId: number | null) => void;

  // 내 프로필에서만 true
  editable?: boolean;

  onCreate?: (name: string) => Promise<void>;
  onRename?: (categoryId: number, name: string) => Promise<void>;
  onDelete?: (categoryId: number) => Promise<void>;
}

// null = 편집 안 함, "new" = 새로 추가, number = 해당 카테고리 이름 수정
type EditingTarget = number | "new" | null;

export default function CategoryPanel({
  categories,
  selectedCategory,
  onSelectCategory,
  editable = false,
  onCreate,
  onRename,
  onDelete,
}: CategoryPanelProps) {
  const [editing, setEditing] = useState<EditingTarget>(null);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const startNew = () => {
    setEditing("new");
    setDraft("");
    setError("");
  };

  const startRename = (category: Category) => {
    setEditing(category.id);
    setDraft(category.name);
    setError("");
  };

  const cancelEdit = () => {
    setEditing(null);
    setDraft("");
    setError("");
  };

  const commit = async () => {
    const name = draft.trim();

    if (!name) {
      setError("이름을 입력해주세요.");
      return;
    }

    if (busy) return;

    try {
      setBusy(true);
      setError("");

      if (editing === "new") {
        await onCreate?.(name);
      } else if (typeof editing === "number") {
        await onRename?.(editing, name);
      }

      cancelEdit();
    } catch (e) {
      setError(e instanceof Error ? e.message : "처리에 실패했어요.");
    } finally {
      setBusy(false);
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    // 한글 조합 중 Enter 무시
    if (e.nativeEvent.isComposing) return;

    if (e.key === "Enter") {
      e.preventDefault();
      commit();
    }

    if (e.key === "Escape") {
      cancelEdit();
    }
  };

  const handleDelete = async (category: Category) => {
    if (
      !window.confirm(
        `'${category.name}' 카테고리를 삭제할까요?\n이 카테고리의 일기는 삭제되지 않고 카테고리만 없어져요.`,
      )
    ) {
      return;
    }

    try {
      setBusy(true);
      setError("");

      await onDelete?.(category.id);
    } catch (e) {
      setError(e instanceof Error ? e.message : "삭제에 실패했어요.");
    } finally {
      setBusy(false);
    }
  };

  const renderEditor = () => (
    <div className="pf-category-editor">
      <input
        type="text"
        value={draft}
        maxLength={30}
        autoFocus
        placeholder="카테고리 이름"
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={handleKeyDown}
        disabled={busy}
      />

      <button type="button" onClick={commit} disabled={busy}>
        <Check size={16} aria-hidden="true" />
      </button>

      <button type="button" onClick={cancelEdit} disabled={busy}>
        <X size={16} aria-hidden="true" />
      </button>
    </div>
  );

  return (
    <section className="side-panel category-panel">
      <h3 className="side-panel-title">카테고리</h3>

      <div className="category-content">
        <button
          type="button"
          className={[
            "category-item",
            selectedCategory === null ? "category-item-selected" : "",
          ]
            .filter(Boolean)
            .join(" ")}
          onClick={() => onSelectCategory(null)}
        >
          <span>전체</span>
        </button>

        {categories.map((category) => {
          const selected = selectedCategory === category.id;

          if (editing === category.id) {
            return <div key={category.id}>{renderEditor()}</div>;
          }

          return (
            <div key={category.id} className="pf-category-row">
              <button
                type="button"
                className={[
                  "category-item",
                  selected ? "category-item-selected" : "",
                ]
                  .filter(Boolean)
                  .join(" ")}
                onClick={() => onSelectCategory(category.id)}
              >
                <span>{category.name}</span>
              </button>

              {editable && (
                <span className="pf-category-actions">
                  <button
                    type="button"
                    aria-label={`${category.name} 이름 수정`}
                    onClick={() => startRename(category)}
                    disabled={busy}
                  >
                    <Pencil size={14} aria-hidden="true" />
                  </button>

                  <button
                    type="button"
                    aria-label={`${category.name} 삭제`}
                    onClick={() => handleDelete(category)}
                    disabled={busy}
                  >
                    <X size={16} aria-hidden="true" />
                  </button>
                </span>
              )}
            </div>
          );
        })}

        {editable &&
          (editing === "new" ? (
            renderEditor()
          ) : (
            <button
              type="button"
              className="pf-category-add"
              onClick={startNew}
              disabled={busy}
            >
              <Plus size={14} aria-hidden="true" />
              새 카테고리
            </button>
          ))}

        {error && <p className="pf-category-error">{error}</p>}
      </div>
    </section>
  );
}
