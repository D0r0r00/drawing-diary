import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // Vercel은 도메인 루트(/)에서, GitHub Pages는 /drawing-diary-frontend/ 아래에서 서비스
  // (Vercel 빌드에는 VERCEL 환경변수가 자동으로 들어옴)
  base: process.env.VERCEL ? "/" : "/drawing-diary-frontend/",
  // sockjs-client(실시간 협업)가 Node의 global을 참조해서 브라우저용으로 연결
  define: {
    global: "globalThis",
  },
});
