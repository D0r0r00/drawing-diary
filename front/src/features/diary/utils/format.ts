function parse(value: string) {
  const date = new Date(value);

  return Number.isNaN(date.getTime()) ? null : date;
}

const pad = (n: number) => String(n).padStart(2, "0");

export function formatDate(value: string) {
  const date = parse(value);

  if (!date) return "";

  return `${date.getFullYear()}.${pad(date.getMonth() + 1)}.${pad(date.getDate())}`;
}

export function formatDateTime(value: string) {
  const date = parse(value);

  if (!date) return "";

  return `${formatDate(value)} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export const VISIBILITY_LABEL = {
  PUBLIC: "공개",
  FOLLOWERS_ONLY: "팔로워 공개",
  PRIVATE: "비공개",
} as const;
