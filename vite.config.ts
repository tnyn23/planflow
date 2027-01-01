import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// Cau hinh Vite tuong thich Tauri v2 (cong 1420 co dinh cho dev)
export default defineConfig({
  plugins: [react(), tailwindcss()],
  clearScreen: false,
  server: {
    host: "127.0.0.1",
    port: 1420,
    strictPort: true,
    watch: {
      ignored: [
        "**/src-tauri/**",
        "**/crates/**",
        "**/target/**",
        "**/dist/**",
        "**/tests/**",
        "**/test-samples/**",
        "**/docs/**",
      ],
    },
  },
});
