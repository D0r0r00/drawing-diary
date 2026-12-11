// ========================================
// 채우기(페인트통) — 클릭한 지점과 비슷한 색으로 이어진 영역을 칠한다.
// 화면에 보이는 그림(가이드 제외)을 기준으로 영역을 찾고,
// 칠한 부분만 잘라낸 PNG를 만들어 레이어에 하나의 "획"으로 추가한다.
// ========================================

export interface FillResult {
  src: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

const TOLERANCE = 48; // 색 차이 허용치 (안티앨리어싱된 선 가장자리 무시용)

function hexToRgb(hex: string): [number, number, number] {
  const value = hex.replace("#", "");
  const full =
    value.length === 3
      ? value
          .split("")
          .map((c) => c + c)
          .join("")
      : value;
  const n = parseInt(full, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function floodFill(
  source: HTMLCanvasElement,
  startX: number,
  startY: number,
  color: string,
  opacity: number, // 0~100
): FillResult | null {
  const w = source.width;
  const h = source.height;
  const ctx = source.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;

  const sx = Math.floor(startX);
  const sy = Math.floor(startY);
  if (sx < 0 || sy < 0 || sx >= w || sy >= h) return null;

  const { data } = ctx.getImageData(0, 0, w, h);

  // 투명한 곳은 흰 종이로 취급 (캔버스 배경이 흰색이라 눈에 보이는 대로)
  const rgbAt = (i: number): [number, number, number] => {
    const a = data[i + 3] / 255;
    return [
      data[i] * a + 255 * (1 - a),
      data[i + 1] * a + 255 * (1 - a),
      data[i + 2] * a + 255 * (1 - a),
    ];
  };

  const seed = rgbAt((sy * w + sx) * 4);
  const target = hexToRgb(color);

  // 이미 같은 색이면 칠할 필요 없음
  if (
    opacity >= 100 &&
    Math.abs(seed[0] - target[0]) +
      Math.abs(seed[1] - target[1]) +
      Math.abs(seed[2] - target[2]) <
      6
  ) {
    return null;
  }

  const matches = (p: number) => {
    const [r, g, b] = rgbAt(p * 4);
    return (
      Math.abs(r - seed[0]) <= TOLERANCE &&
      Math.abs(g - seed[1]) <= TOLERANCE &&
      Math.abs(b - seed[2]) <= TOLERANCE
    );
  };

  // 스캔라인 방식으로 영역 찾기
  const mask = new Uint8Array(w * h);
  const stack: number[] = [sx, sy];
  let minX = sx;
  let maxX = sx;
  let minY = sy;
  let maxY = sy;

  while (stack.length) {
    const y = stack.pop() as number;
    let x = stack.pop() as number;

    let p = y * w + x;
    while (x >= 0 && !mask[p] && matches(p)) {
      x -= 1;
      p -= 1;
    }
    x += 1;
    p += 1;

    let spanUp = false;
    let spanDown = false;

    while (x < w && !mask[p] && matches(p)) {
      mask[p] = 1;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;

      if (y > 0) {
        const up = p - w;
        if (!mask[up] && matches(up)) {
          if (!spanUp) {
            stack.push(x, y - 1);
            spanUp = true;
          }
        } else spanUp = false;
      }

      if (y < h - 1) {
        const down = p + w;
        if (!mask[down] && matches(down)) {
          if (!spanDown) {
            stack.push(x, y + 1);
            spanDown = true;
          }
        } else spanDown = false;
      }

      x += 1;
      p += 1;
    }
  }

  // 선 가장자리에 흰 틈이 남지 않도록 1px 넓히기
  const pad = 1;
  minX = Math.max(0, minX - pad);
  minY = Math.max(0, minY - pad);
  maxX = Math.min(w - 1, maxX + pad);
  maxY = Math.min(h - 1, maxY + pad);

  const bw = maxX - minX + 1;
  const bh = maxY - minY + 1;

  const out = document.createElement("canvas");
  out.width = bw;
  out.height = bh;
  const octx = out.getContext("2d");
  if (!octx) return null;

  const img = octx.createImageData(bw, bh);
  const alpha = Math.round((Math.min(100, Math.max(0, opacity)) / 100) * 255);

  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const p = y * w + x;
      const filled =
        mask[p] ||
        (x > 0 && mask[p - 1]) ||
        (x < w - 1 && mask[p + 1]) ||
        (y > 0 && mask[p - w]) ||
        (y < h - 1 && mask[p + w]);

      if (!filled) continue;

      const o = ((y - minY) * bw + (x - minX)) * 4;
      img.data[o] = target[0];
      img.data[o + 1] = target[1];
      img.data[o + 2] = target[2];
      img.data[o + 3] = alpha;
    }
  }

  octx.putImageData(img, 0, 0);

  return {
    src: out.toDataURL("image/png"),
    x: minX,
    y: minY,
    width: bw,
    height: bh,
  };
}
