import { create } from "zustand";

// AI 선화 가이드 (그리는 동안 밑그림으로만 보이고 발행 이미지에는 포함되지 않음)
interface GuideState {
  imageUrl: string | null; // blob: URL
  opacity: number; // 0~100
  visible: boolean;

  setGuide: (imageUrl: string) => void;
  clearGuide: () => void;
  setOpacity: (opacity: number) => void;
  setVisible: (visible: boolean) => void;
}

function revoke(url: string | null) {
  if (url && url.startsWith("blob:")) {
    URL.revokeObjectURL(url);
  }
}

export const useGuideStore = create<GuideState>((set, get) => ({
  imageUrl: null,
  opacity: 40,
  visible: true,

  setGuide: (imageUrl) => {
    revoke(get().imageUrl);

    set({ imageUrl, visible: true });
  },

  clearGuide: () => {
    revoke(get().imageUrl);

    set({ imageUrl: null });
  },

  setOpacity: (opacity) => set({ opacity }),

  setVisible: (visible) => set({ visible }),
}));
