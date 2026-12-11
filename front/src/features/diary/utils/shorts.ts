// ========================================
// 그림일기 쇼츠 (15초 세로 영상) — 브라우저에서 생성
// canvas에 장면을 그리면서 MediaRecorder로 녹화한다.
// AI 서버 /ai/shorts 와 같은 구성(인트로 → 그림 확대·이동 + 자막 → 아웃트로)
// ========================================

import { createBgm } from "./shortsMusic";
import type { MusicMood } from "./shortsMusic";

export interface ShortsInput {
  imageSrc: string; // data URL 권장 (다른 도메인 이미지는 CORS 필요)
  title: string;
  content: string;
  date: string; // 화면에 보일 날짜 문자열
  author?: string;
  music?: MusicMood | null; // 있으면 그림 색채에 맞는 배경 음악을 넣음
}

export interface ShortsResult {
  blob: Blob;
  url: string;
  extension: "mp4" | "webm";
}

const W = 540;
const H = 960;
const FPS = 30;
const DURATION = 15_000;

const INTRO_END = 2_500;
const OUTRO_START = 11_500;

const FONT =
  '"NanumSquare Neo", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
const INK = "#111111";
const SUB = "#8f8f8f";

export function isShortsSupported() {
  return (
    typeof MediaRecorder !== "undefined" &&
    typeof HTMLCanvasElement.prototype.captureStream === "function"
  );
}

function pickMimeType(withAudio: boolean): {
  mime: string;
  extension: "mp4" | "webm";
} {
  const candidates: [string, "mp4" | "webm"][] = [
    ...(withAudio
      ? ([
          ["video/mp4;codecs=avc1,mp4a.40.2", "mp4"],
          ["video/mp4;codecs=avc1,opus", "mp4"],
          ["video/webm;codecs=vp9,opus", "webm"],
          ["video/webm;codecs=vp8,opus", "webm"],
        ] as [string, "mp4" | "webm"][])
      : []),
    ["video/mp4;codecs=avc1", "mp4"],
    ["video/mp4", "mp4"],
    ["video/webm;codecs=vp9", "webm"],
    ["video/webm;codecs=vp8", "webm"],
    ["video/webm", "webm"],
  ];

  for (const [mime, extension] of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) return { mime, extension };
  }

  return { mime: "", extension: "webm" };
}

function loadImage(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    if (!src.startsWith("data:")) image.crossOrigin = "anonymous";
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("그림을 불러오지 못했어요."));
    image.src = src;
  });
}

const clamp = (v: number, min = 0, max = 1) => Math.min(max, Math.max(min, v));
const ease = (t: number) => 1 - Math.pow(1 - clamp(t), 3); // easeOutCubic

// 한글은 글자 단위로 줄바꿈
function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
) {
  const lines: string[] = [];

  for (const paragraph of text.split(/\n+/)) {
    let line = "";
    for (const ch of Array.from(paragraph)) {
      if (ctx.measureText(line + ch).width > maxWidth && line) {
        lines.push(line.trimEnd());
        line = ch === " " ? "" : ch;
      } else {
        line += ch;
      }
    }
    if (line.trim()) lines.push(line.trim());
  }

  return lines;
}

// 일기 내용을 자막 묶음(최대 2줄)으로 나누기
function buildCaptions(ctx: CanvasRenderingContext2D, content: string) {
  ctx.font = `700 26px ${FONT}`;

  const sentences = content
    .replace(/\s+/g, " ")
    .split(/(?<=[.!?。…~])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const captions: string[][] = [];
  for (const sentence of sentences.length
    ? sentences
    : [content.trim() || " "]) {
    const lines = wrapText(ctx, sentence, W - 120);
    for (let i = 0; i < lines.length; i += 2)
      captions.push(lines.slice(i, i + 2));
  }

  // 너무 많으면 화면에 담을 수 있는 만큼만 (최대 6장면)
  return captions.slice(0, 6);
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// 그림 칸: 흰 바탕 + 검정 테두리 + 안쪽에서 확대/이동(켄 번즈)
function drawPicture(
  ctx: CanvasRenderingContext2D,
  image: HTMLImageElement,
  box: { x: number; y: number; w: number; h: number },
  zoom: number,
  panX: number,
  panY: number,
) {
  ctx.save();
  roundRect(ctx, box.x, box.y, box.w, box.h, 18);
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.clip();

  const fit = Math.min(box.w / image.width, box.h / image.height) * zoom;
  const dw = image.width * fit;
  const dh = image.height * fit;
  const dx = box.x + (box.w - dw) / 2 + panX * (dw - box.w) * 0.5;
  const dy = box.y + (box.h - dh) / 2 + panY * (dh - box.h) * 0.5;
  ctx.drawImage(image, dx, dy, dw, dh);
  ctx.restore();

  ctx.save();
  roundRect(ctx, box.x, box.y, box.w, box.h, 18);
  ctx.lineWidth = 3;
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.restore();
}

function drawFrame(
  ctx: CanvasRenderingContext2D,
  t: number,
  image: HTMLImageElement,
  input: ShortsInput,
  captions: string[][],
) {
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";

  // 상단 로고 (항상)
  ctx.fillStyle = INK;
  ctx.font = `800 22px ${FONT}`;
  ctx.fillText("drawing diary", W / 2, 70);

  if (t < INTRO_END) {
    // ---------- 인트로: 날짜 + 제목 ----------
    const a = ease(t / 900);
    ctx.globalAlpha = a;
    ctx.fillStyle = SUB;
    ctx.font = `700 24px ${FONT}`;
    ctx.fillText(input.date, W / 2, H / 2 - 60 + (1 - a) * 20);

    ctx.fillStyle = INK;
    ctx.font = `800 44px ${FONT}`;
    const lines = wrapText(
      ctx,
      input.title || "오늘의 그림일기",
      W - 100,
    ).slice(0, 3);
    lines.forEach((line, i) => {
      ctx.fillText(line, W / 2, H / 2 + i * 56 + (1 - a) * 20);
    });

    if (input.author) {
      ctx.fillStyle = SUB;
      ctx.font = `700 22px ${FONT}`;
      ctx.fillText(`@${input.author}`, W / 2, H / 2 + lines.length * 56 + 30);
    }
    ctx.globalAlpha = 1;
    return;
  }

  if (t < OUTRO_START) {
    // ---------- 본편: 그림 확대·이동 + 자막 ----------
    const p = (t - INTRO_END) / (OUTRO_START - INTRO_END); // 0~1
    const appear = ease((t - INTRO_END) / 600);
    const box = { x: 30, y: 130, w: W - 60, h: 520 };

    ctx.globalAlpha = appear;
    drawPicture(
      ctx,
      image,
      box,
      1 + 0.25 * p,
      Math.sin(p * Math.PI) * 0.6 - 0.3,
      -0.2 + 0.4 * p,
    );

    // 자막: 장면을 균등 분할
    if (captions.length) {
      const idx = Math.min(
        captions.length - 1,
        Math.floor(p * captions.length),
      );
      const local = p * captions.length - idx;
      const fade =
        clamp(local / 0.15) *
        clamp((1 - local) / 0.12 + (idx === captions.length - 1 ? 1 : 0));

      ctx.globalAlpha = appear * fade;
      ctx.font = `700 26px ${FONT}`;
      const lines = captions[idx];
      const top = 720;
      lines.forEach((line, i) => {
        ctx.fillStyle = INK;
        ctx.fillText(line, W / 2, top + i * 40);
      });
    }

    // 진행 바
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#ececec";
    roundRect(ctx, 60, 880, W - 120, 6, 3);
    ctx.fill();
    ctx.fillStyle = INK;
    roundRect(ctx, 60, 880, (W - 120) * p, 6, 3);
    ctx.fill();
    return;
  }

  // ---------- 아웃트로: 그림 전체 + 제목 ----------
  const a = ease((t - OUTRO_START) / 800);
  ctx.globalAlpha = a;
  const box = { x: 70, y: 200, w: W - 140, h: 380 };
  drawPicture(ctx, image, box, 1, 0, 0);

  ctx.fillStyle = INK;
  ctx.font = `800 34px ${FONT}`;
  wrapText(ctx, input.title || "오늘의 그림일기", W - 100)
    .slice(0, 2)
    .forEach((line, i) => ctx.fillText(line, W / 2, 660 + i * 46));

  ctx.fillStyle = SUB;
  ctx.font = `700 22px ${FONT}`;
  ctx.fillText(input.date, W / 2, 770);

  ctx.fillStyle = INK;
  ctx.font = `800 20px ${FONT}`;
  ctx.fillText("친구와 함께 그리는 그림일기", W / 2, 860);
  ctx.globalAlpha = 1;
}

export async function renderShorts(
  input: ShortsInput,
  onProgress?: (ratio: number) => void,
): Promise<ShortsResult> {
  if (!isShortsSupported()) {
    throw new Error("이 브라우저는 영상 만들기를 지원하지 않아요.");
  }

  // 폰트가 로드된 뒤에 그려야 글꼴이 깨지지 않음
  try {
    await Promise.all([
      document.fonts.load(`800 40px ${FONT}`),
      document.fonts.load(`700 26px ${FONT}`),
    ]);
  } catch {
    // 폰트 로드 실패 시 시스템 폰트로 진행
  }

  const image = await loadImage(input.imageSrc);

  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("캔버스를 만들 수 없어요.");

  const captions = buildCaptions(ctx, input.content);
  // 배경 음악 (실패해도 영상은 만들도록)
  let bgm: ReturnType<typeof createBgm> | null = null;
  if (input.music) {
    try {
      bgm = createBgm(input.music, DURATION / 1000);
    } catch (error) {
      console.warn("배경 음악 생성 실패, 음악 없이 진행:", error);
    }
  }

  const { mime, extension } = pickMimeType(Boolean(bgm));

  drawFrame(ctx, 0, image, input, captions);

  const videoStream = canvas.captureStream(FPS);
  const stream = new MediaStream([
    ...videoStream.getVideoTracks(),
    ...(bgm ? bgm.stream.getAudioTracks() : []),
  ]);
  const recorder = new MediaRecorder(stream, {
    ...(mime ? { mimeType: mime } : {}),
    videoBitsPerSecond: 4_000_000,
    audioBitsPerSecond: 128_000,
  });

  const chunks: Blob[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data);
  };

  const stopped = new Promise<void>((resolve) => {
    recorder.onstop = () => resolve();
  });

  recorder.start(250);
  bgm?.start();
  const startedAt = performance.now();

  // 탭이 백그라운드여도 멈추지 않도록 rAF 대신 타이머로 프레임 그리기
  await new Promise<void>((resolve) => {
    const timer = window.setInterval(() => {
      const t = performance.now() - startedAt;
      drawFrame(ctx, Math.min(t, DURATION), image, input, captions);
      onProgress?.(Math.min(1, t / DURATION));

      if (t >= DURATION) {
        window.clearInterval(timer);
        resolve();
      }
    }, 1000 / FPS);
  });

  recorder.stop();
  await stopped;
  stream.getTracks().forEach((track) => track.stop());
  videoStream.getTracks().forEach((track) => track.stop());
  bgm?.stop();

  const blob = new Blob(chunks, { type: mime.split(";")[0] || "video/webm" });

  return { blob, url: URL.createObjectURL(blob), extension };
}
