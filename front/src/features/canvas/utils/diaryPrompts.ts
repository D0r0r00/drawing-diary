// ========================================
// 일기 쓸 거리 — 그림 색채 분석 기반 질문 제안 (규칙 기반, AI 아님)
// 지금 그린 그림의 색 분포를 보고 어울리는 질문을 골라 준다.
// AI 서버에 그림 설명 기반 질문 API(예: POST /api/ai/prompts)가 생기면
// suggestPrompts 대신 그 응답을 쓰면 됨
// ========================================

export type ColorGroup =
  "blue" | "green" | "warm" | "yellow" | "pink" | "dark" | "pencil";

export interface DiaryPrompt {
  question: string;
  starter: string; // 누르면 일기 칸에 이어 붙일 첫 문장
}

export interface PromptSet {
  reason: string | null; // 왜 이 질문인지 (예: "하늘색이 많이 보여요")
  prompts: DiaryPrompt[];
}

const GROUP_LABEL: Record<ColorGroup, string> = {
  blue: "하늘색·파란색이 많이 보여요",
  green: "초록색이 많이 보여요",
  warm: "따뜻한 색이 많이 보여요",
  yellow: "노란색이 많이 보여요",
  pink: "분홍·보라색이 많이 보여요",
  dark: "어두운 색이 많이 보여요",
  pencil: "선으로만 그렸네요",
};

const BY_GROUP: Record<ColorGroup, DiaryPrompt[]> = {
  blue: [
    {
      question: "하늘이나 물이 보이는 곳에 있었나요? 어디였나요?",
      starter: "오늘은 ",
    },
    {
      question: "바다, 강, 하늘 중 무엇을 그렸나요? 거기서 무엇을 했나요?",
      starter: "그림 속 파란색은 ",
    },
    { question: "오늘 하늘은 어떤 모습이었나요?", starter: "오늘 하늘은 " },
  ],
  green: [
    {
      question: "공원이나 숲처럼 초록이 가득한 곳에 갔나요?",
      starter: "오늘은 ",
    },
    { question: "바깥 공기와 바람은 어땠나요?", starter: "밖에 나가 보니 " },
    { question: "산책하면서 본 것 중 기억나는 게 있나요?", starter: "걷다가 " },
  ],
  warm: [
    { question: "맛있는 걸 먹었나요? 무엇이었나요?", starter: "오늘 먹은 " },
    { question: "노을이나 따뜻한 불빛을 봤나요?", starter: "해가 질 무렵 " },
    {
      question: "오늘 가장 신났던 순간은 언제였나요?",
      starter: "가장 신났던 순간은 ",
    },
  ],
  yellow: [
    {
      question: "햇살이 좋은 날이었나요? 날씨는 어땠나요?",
      starter: "오늘 날씨는 ",
    },
    { question: "웃음이 났던 일이 있었나요?", starter: "오늘 웃었던 일은 " },
  ],
  pink: [
    {
      question: "마음이 따뜻해진 순간이 있었나요?",
      starter: "마음이 따뜻해진 건 ",
    },
    {
      question: "선물이나 꽃처럼 특별한 걸 받거나 줬나요?",
      starter: "오늘은 ",
    },
  ],
  dark: [
    {
      question: "늦은 시간이었나요? 그때 무엇을 하고 있었나요?",
      starter: "늦은 시간, ",
    },
    { question: "밤에 본 풍경 중 기억에 남는 게 있나요?", starter: "밤에 " },
    {
      question: "조금 지치거나 생각이 많았던 하루였나요?",
      starter: "오늘은 조금 ",
    },
  ],
  pencil: [
    {
      question: "그림에 그린 사람이나 물건은 무엇인가요?",
      starter: "그림 속에는 ",
    },
    {
      question: "색을 칠한다면 어떤 색으로 칠하고 싶나요? 왜요?",
      starter: "이 그림에 색을 칠한다면 ",
    },
  ],
};

const GENERAL: DiaryPrompt[] = [
  { question: "누구와 함께였나요?", starter: "오늘은 " },
  { question: "그때 기분을 한 단어로 표현하면?", starter: "그때 기분은 " },
  { question: "오늘 처음 해 본 일이 있나요?", starter: "오늘 처음으로 " },
  { question: "그 순간 들린 소리나 냄새가 있었나요?", starter: "그때 " },
  { question: "내일도 하고 싶은 일이 있나요?", starter: "내일은 " },
  {
    question: "오늘 하루 중 다시 돌아가고 싶은 순간은?",
    starter: "다시 돌아가고 싶은 순간은 ",
  },
];

// ---------- 색 분석 ----------

interface ColorShares {
  drawnRatio: number; // 캔버스 중 실제로 그린 비율
  shares: Record<ColorGroup, number>; // 그린 픽셀 중 각 색 그룹 비율
}

function loadImage(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("그림을 읽지 못했어요."));
    image.src = src;
  });
}

export async function analyzeColorShares(
  dataUrl: string,
): Promise<ColorShares> {
  const image = await loadImage(dataUrl);
  const ratio = Math.min(1, 160 / Math.max(image.width, image.height));
  const w = Math.max(1, Math.round(image.width * ratio));
  const h = Math.max(1, Math.round(image.height * ratio));

  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("캔버스를 만들 수 없어요.");
  ctx.drawImage(image, 0, 0, w, h);

  const { data } = ctx.getImageData(0, 0, w, h);
  const shares: Record<ColorGroup, number> = {
    blue: 0,
    green: 0,
    warm: 0,
    yellow: 0,
    pink: 0,
    dark: 0,
    pencil: 0,
  };
  let drawn = 0;

  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 128) continue;
    const r = data[i] / 255;
    const g = data[i + 1] / 255;
    const b = data[i + 2] / 255;
    if (0.299 * r + 0.587 * g + 0.114 * b >= 0.96) continue; // 흰 배경 제외

    drawn += 1;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const s = max === 0 ? 0 : (max - min) / max;

    if (max < 0.3) {
      shares.dark += 1;
      continue;
    }
    if (s < 0.15) {
      shares.pencil += 1;
      continue;
    }

    // 색상(hue) 0~360
    const d = max - min;
    let hue =
      max === r
        ? ((g - b) / d) % 6
        : max === g
          ? (b - r) / d + 2
          : (r - g) / d + 4;
    hue = (hue * 60 + 360) % 360;

    if (hue < 45 || hue >= 330) shares.warm += 1;
    else if (hue < 70) shares.yellow += 1;
    else if (hue < 170) shares.green += 1;
    else if (hue < 255) shares.blue += 1;
    else shares.pink += 1;
  }

  if (drawn > 0) {
    (Object.keys(shares) as ColorGroup[]).forEach((k) => {
      shares[k] /= drawn;
    });
  }

  return { drawnRatio: drawn / (w * h), shares };
}

// ---------- 질문 고르기 ----------

function pick<T>(list: T[], seed: number): T {
  return list[Math.abs(seed) % list.length];
}

// seed를 바꾸면(“다른 질문”) 같은 그림에서도 다른 조합이 나옴
export function suggestPrompts(
  colors: ColorShares | null,
  seed: number,
): PromptSet {
  const general = [...GENERAL];
  const takeGeneral = (n: number) => {
    const out: DiaryPrompt[] = [];
    for (let i = 0; i < n && general.length; i++) {
      out.push(
        general.splice(Math.abs(seed * 7 + i * 3) % general.length, 1)[0],
      );
    }
    return out;
  };

  // 아직 거의 안 그렸으면 공통 질문만
  if (!colors || colors.drawnRatio < 0.01) {
    return { reason: null, prompts: takeGeneral(3) };
  }

  // 15% 이상인 색 그룹을 많은 순으로 최대 2개
  const top = (Object.entries(colors.shares) as [ColorGroup, number][])
    .filter(([, v]) => v >= 0.15)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 2)
    .map(([k]) => k);

  if (top.length === 0) {
    return { reason: "여러 가지 색을 골고루 썼네요", prompts: takeGeneral(3) };
  }

  const prompts = top.map((group, i) => pick(BY_GROUP[group], seed + i));
  return {
    reason: GROUP_LABEL[top[0]],
    prompts: [...prompts, ...takeGeneral(3 - prompts.length)],
  };
}
