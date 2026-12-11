import { useDebouncedSearch } from "../hooks/useDebouncedSearch";
import { searchTags } from "../services/searchService";

interface TagSuggestionsProps {
  query: string;
  selected: string[]; // 이미 추가한 태그(대소문자 무시하고 제외)
  disabled?: boolean;
  onPick: (name: string) => void;
}

// 태그 입력창 아래에 뜨는 자동완성 칩 목록
export default function TagSuggestions({
  query,
  selected,
  disabled = false,
  onPick,
}: TagSuggestionsProps) {
  const { results } = useDebouncedSearch(query, searchTags);

  const picked = new Set(selected.map((t) => t.toLowerCase()));
  const items = results
    .filter((tag) => !picked.has(tag.name.toLowerCase()))
    .slice(0, 8);

  if (disabled || items.length === 0) return null;

  return (
    <div className="pd-suggest" role="listbox" aria-label="태그 추천">
      {items.map((tag) => (
        <button
          key={tag.tagId}
          type="button"
          role="option"
          aria-selected={false}
          className="pd-suggest-item"
          // blur보다 먼저 실행되도록 mousedown 사용
          onMouseDown={(e) => {
            e.preventDefault();
            onPick(tag.name);
          }}
        >
          #{tag.name}
        </button>
      ))}
    </div>
  );
}
