import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// Chỉ áp dụng khi build. Vite dev vẫn được dùng HMR qua localhost.
function selfContainedDocument() {
  return {
    name: 'paperfire:self-contained-document',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(html) {
        const threeLicense = readFileSync(new URL('./licenses/three-LICENSE.txt', import.meta.url), 'utf8');
        // Chèn chuỗi để giữ dấu nháy CSP cho cả trình duyệt và plugin singlefile.
        const policy = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; media-src data: blob:; connect-src 'none'; object-src 'none'; base-uri 'none'";
        const licenses = JSON.stringify({ three: threeLicense }).replaceAll('<', '\\u003c');
        return html.replace(/<head>/i, `<head>\n<meta http-equiv="Content-Security-Policy" content="${policy}">\n<script type="application/json" id="third-party-licenses">${licenses}</script>`);
      },
    },
  };
}

export default defineConfig({
  base: './',
  // Tài nguyên cần chạy phải import từ src/assets; public không tự được nhúng.
  publicDir: false,
  plugins: [viteSingleFile(), selfContainedDocument()],
  build: {
    outDir: 'dist',
    modulePreload: false,
    sourcemap: false,
    cssCodeSplit: false,
    assetsInlineLimit: () => true,
    // Giữ thông báo giấy phép trong mã đóng gói; bản MIT đầy đủ cũng được nhúng ở head.
    minify: 'oxc',
  },
});
