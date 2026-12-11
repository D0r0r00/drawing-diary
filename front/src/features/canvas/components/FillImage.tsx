import { useEffect, useState } from "react";
import { Image as KonvaImage } from "react-konva";

import type { Stroke } from "../types/stroke";

// 채우기 획(이미지) 렌더링
export default function FillImage({ stroke }: { stroke: Stroke }) {
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const src = stroke.fill?.src;

  useEffect(() => {
    if (!src) return;

    let cancelled = false;
    const img = new window.Image();
    img.onload = () => {
      if (!cancelled) setImage(img);
    };
    img.src = src;

    return () => {
      cancelled = true;
    };
  }, [src]);

  if (!stroke.fill || !image) return null;

  return (
    <KonvaImage
      image={image}
      x={stroke.fill.x}
      y={stroke.fill.y}
      width={stroke.fill.width}
      height={stroke.fill.height}
      listening={false}
    />
  );
}
