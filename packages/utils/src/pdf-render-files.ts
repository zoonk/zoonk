/**
 * What drawing a PDF's page loads from disk, for `outputFileTracingIncludes` of an app in `apps/`: PDF.js finds
 * these by itself while it runs, so a build doesn't see them.
 * @lintignore `next.config.ts` reads it.
 */
export const PDF_RENDER_FILES = [
  "../../packages/core/node_modules/pdfjs-dist/package.json",
  "../../node_modules/.pnpm/pdfjs-dist@*/node_modules/pdfjs-dist/{cmaps,standard_fonts,wasm}/**",
  "../../node_modules/.pnpm/pdfjs-dist@*/node_modules/@napi-rs/canvas",
  "../../node_modules/.pnpm/@napi-rs+canvas@*/node_modules/@napi-rs/**",
  "../../node_modules/.pnpm/@napi-rs+canvas-*@*/node_modules/@napi-rs/**",
];
