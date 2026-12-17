import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  base: "/drawing-diary-frontend/",
  // sockjs-client(실시간 협업)가 Node의 global을 참조해서 브라우저용으로 연결
  define: {
    global: "globalThis",
  },
});
