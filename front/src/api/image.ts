import { apiFetch } from "./client";

export interface UploadImageResponse {
  url: string;
}

// Base64(또는 data URL) → Blob
function base64ToBlob(canvasData: string, type = "image/png"): Blob {
  const base64 = canvasData.includes(",")
    ? canvasData.split(",")[1]
    : canvasData;

  if (!base64) {
    throw new Error("이미지 데이터가 없습니다.");
  }

  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);

  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }

  return new Blob([bytes], { type });
}

// Blob / File 업로드 (프로필 이미지 등에서도 사용)
export async function uploadImageBlob(
  file: Blob,
  filename = "image.png",
): Promise<UploadImageResponse> {
  // 허용 형식: png, jpeg / 최대 10MB
  if (file.type && file.type !== "image/png" && file.type !== "image/jpeg") {
    throw new Error("PNG 또는 JPEG 이미지만 업로드할 수 있습니다.");
  }

  if (file.size > 10 * 1024 * 1024) {
    throw new Error("이미지는 10MB 이하여야 합니다.");
  }

  const formData = new FormData();
  formData.append("file", file, filename);

  const data = await apiFetch<UploadImageResponse | null>("/api/images", {
    method: "POST",
    body: formData,
  });

  if (!data?.url) {
    throw new Error("이미지 URL을 받지 못했습니다.");
  }

  return data;
}

// 캔버스 Base64 업로드 (기존 CanvasPage 호환)
export async function uploadImage(
  canvasData: string,
): Promise<UploadImageResponse> {
  return uploadImageBlob(base64ToBlob(canvasData), "drawing-diary.png");
}
