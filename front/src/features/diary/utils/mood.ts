import { apiFetch } from "../../../api/client";

// ========================================
// 그림 무드 분석
// AI 서버 ai-server/app/services/mood_service.py (POST /api/ai/mood)와
// 같은 공식이다. 일기 무드는 백엔드(POST /api/diaries/{id}/ai-mood)를 거쳐
// AI 서버 결과를 쓰고, 서버가 응답하지 못하면 아래 브라우저 계산으로 대체한다.
//
// 공식 (mood_service.py 기준)
//   그림 영역  : 흰 배경(gray >= 245) 제외 (+ 투명 픽셀 제외)
//   명도/채도  : HSV의 V, S 평균
//   무채색 비율 : S < 30/255 인 픽셀 비율
//   Pleasure   : 0.69 × 명도 + 0.22 × 채도
//   주요 색상  : RGB를 32단위로 양자화해 많이 쓴 5개
// ========================================

export interface MoodResult {
  brightness: number; // 명도 0~100 (HSV의 V 평균)
  saturation: number; // 채도 0~100 (HSV의 S 평균)
  achromatic: number; // 무채색 비율 0~100 (채도가 아주 낮은 픽셀 비율)
  palette: string[]; // 대표색 hex 최대 5개 (많이 쓴 순)
  paletteRatios: number[]; // 대표색별 비율 0~1 (서버 dominantColors.ratio와 같음)
  score: number; // Pleasure 지수 × 100 (0~91)
  label: string; // 한 줄 무드 이름
  source?: "server" | "browser"; // AI 서버 분석인지, 브라우저 계산(대체)인지
}

const SAMPLE_SIZE = 160; // 분석용으로 줄일 최대 변 길이(px)
const ACHROMATIC_S = 30 / 255; // 이 채도 미만은 무채색 (OpenCV S < 30)
const WHITE_GRAY = 245; // 이 밝기 이상은 흰 배경으로 보고 제외

// Pleasure 지수 (명도·채도는 0~100) → 0~100 점수로 표시
export function moodScore(brightness: number, saturation: number) {
  return Math.round(0.69 * brightness + 0.22 * saturation);
}

export function moodLabel(b: number, s: number) {
  if (b >= 70) return s >= 45 ? "밝고 선명한" : "밝고 포근한";
  if (b >= 45) return s >= 45 ? "생기 있는" : "차분한";
  return s >= 45 ? "깊고 강렬한" : "어둡고 고요한";
}

function toHex(r: number, g: number, b: number) {
  return (
    "#" +
    [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")
  );
}

function loadImage(src: string, crossOrigin: boolean) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    if (crossOrigin) image.crossOrigin = "anonymous";
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("이미지를 불러오지 못했어요."));
    image.src = src;
  });
}

export async function analyzeImage(src: string): Promise<MoodResult> {
  const image = await loadImage(src, !src.startsWith("data:"));

  const ratio = Math.min(1, SAMPLE_SIZE / Math.max(image.width, image.height));
  const w = Math.max(1, Math.round(image.width * ratio));
  const h = Math.max(1, Math.round(image.height * ratio));

  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;

  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("캔버스를 만들 수 없어요.");

  ctx.drawImage(image, 0, 0, w, h);

  // 다른 도메인 이미지에 CORS 허용이 없으면 여기서 SecurityError
  const { data } = ctx.getImageData(0, 0, w, h);

  let count = 0;
  let sumV = 0;
  let sumS = 0;
  let gray = 0;

  // 주요 색상: RGB를 32단위로 양자화해서 빈도 집계
  const buckets = new Map<number, number>();

  for (let i = 0; i < data.length; i += 4) {
    const alpha = data[i + 3];
    if (alpha < 128) continue; // 투명(안 그린 곳)은 제외

    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];

    // OpenCV 그레이 변환과 같은 가중치로 흰 배경 제외
    if (0.299 * r + 0.587 * g + 0.114 * b >= WHITE_GRAY) continue;

    const max = Math.max(r, g, b) / 255;
    const min = Math.min(r, g, b) / 255;
    const s = max === 0 ? 0 : (max - min) / max;

    count += 1;
    sumV += max;
    sumS += s;
    if (s < ACHROMATIC_S) gray += 1;

    const key = ((r >> 5) << 6) | ((g >> 5) << 3) | (b >> 5);
    buckets.set(key, (buckets.get(key) ?? 0) + 1);
  }

  if (count === 0) {
    return {
      brightness: 0,
      saturation: 0,
      achromatic: 0,
      palette: [],
      paletteRatios: [],
      score: 0,
      label: "빈 그림",
    };
  }

  // 많이 쓴 순 5개 (서버처럼 양자화된 값 그대로: 채널값 = 단계 × 32)
  const top = [...buckets.entries()].sort((x, y) => y[1] - x[1]).slice(0, 5);
  const palette = top.map(([key]) =>
    toHex(((key >> 6) & 7) * 32, ((key >> 3) & 7) * 32, (key & 7) * 32),
  );
  const paletteRatios = top.map(([, n]) => n / count);

  const brightness = Math.round((sumV / count) * 100);
  const saturation = Math.round((sumS / count) * 100);
  const achromatic = Math.round((gray / count) * 100);

  return {
    brightness,
    saturation,
    achromatic,
    palette,
    paletteRatios,
    score: moodScore(brightness, saturation),
    label: moodLabel(brightness, saturation),
  };
}

// 그림 데이터 우선순위: 원본 canvasData(base64, 항상 분석 가능) → 이미지 URL
function canvasDataToSrc(canvasData: string) {
  return canvasData.startsWith("data:")
    ? canvasData
    : `data:image/png;base64,${canvasData}`;
}

// ========================================
// AI 서버 무드 분석 (POST /api/diaries/{id}/ai-mood, 백엔드가 AI 서버를 대신 호출)
// 실패하면(서버 잠듦·webp 그림·네트워크) 같은 공식의 브라우저 계산으로 대체
// ========================================

interface ServerMood {
  brightness: number; // 0~1
  saturation: number; // 0~1
  achromaticRatio: number; // 0~1
  pleasureIndex: number; // 0~1
  dominantColors: { hex: string; ratio: number }[];
}

const SERVER_TIMEOUT = 90_000; // Render 무료 서버가 깨어나는 데 ~1분
const MAX_PARALLEL = 3; // 트래커에서 한꺼번에 몰리지 않게

let running = 0;
const waiting: (() => void)[] = [];

async function withLimit<T>(task: () => Promise<T>): Promise<T> {
  if (running >= MAX_PARALLEL) {
    await new Promise<void>((resolve) => waiting.push(resolve));
  }
  running += 1;
  try {
    return await task();
  } finally {
    running -= 1;
    waiting.shift()?.();
  }
}

async function fetchServerMood(diaryId: number): Promise<MoodResult> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), SERVER_TIMEOUT);

  try {
    const data = await apiFetch<ServerMood>(`/api/diaries/${diaryId}/ai-mood`, {
      method: "POST",
      signal: controller.signal,
    });

    if (
      typeof data?.brightness !== "number" ||
      typeof data?.saturation !== "number"
    ) {
      throw new Error("무드 응답 형식이 올바르지 않아요.");
    }

    const brightness = Math.round(data.brightness * 100);
    const saturation = Math.round(data.saturation * 100);
    const colors = Array.isArray(data.dominantColors)
      ? data.dominantColors.slice(0, 5)
      : [];

    return {
      brightness,
      saturation,
      achromatic: Math.round((data.achromaticRatio ?? 0) * 100),
      palette: colors.map((c) => c.hex.toLowerCase()),
      paletteRatios: colors.map((c) => c.ratio),
      score: Math.round((data.pleasureIndex ?? 0) * 100),
      label: moodLabel(brightness, saturation),
      source: "server",
    };
  } finally {
    window.clearTimeout(timer);
  }
}

async function analyzeInBrowser(diary: {
  canvasData?: string | null;
  imageUrl?: string | null;
}): Promise<MoodResult> {
  const sources = [
    diary.canvasData ? canvasDataToSrc(diary.canvasData) : null,
    diary.imageUrl ?? null,
  ].filter((src): src is string => Boolean(src));

  let lastError: unknown = new Error("분석할 그림이 없어요.");

  for (const src of sources) {
    try {
      return { ...(await analyzeImage(src)), source: "browser" };
    } catch (error) {
      lastError = error;
    }
  }

  throw lastError;
}

// 같은 일기를 여러 화면에서 동시에 요청해도 서버는 한 번만 부르도록 Promise를 캐시
const cache = new Map<number, Promise<MoodResult>>();

export function analyzeDiaryMood(diary: {
  id: number;
  canvasData?: string | null;
  imageUrl?: string | null;
}): Promise<MoodResult> {
  const cached = cache.get(diary.id);
  if (cached) return cached;

  const job = withLimit(() => fetchServerMood(diary.id)).catch((error) => {
    console.warn(
      `AI 서버 무드 분석 실패(일기 ${diary.id}), 브라우저 계산으로 대체:`,
      error,
    );
    return analyzeInBrowser(diary);
  });

  // 둘 다 실패하면 다음에 다시 시도할 수 있게 캐시에서 뺌
  job.catch(() => cache.delete(diary.id));
  cache.set(diary.id, job);

  return job;
}
