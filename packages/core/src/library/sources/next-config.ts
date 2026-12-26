/**
 * What opens Excel, Word and PDF files, for the `serverExternalPackages` of every Next app that does. Both find
 * their own parts as they run, which a bundle can't follow: every file fails there and none does from source.
 *
 * @public
 */
export const DOCUMENT_READERS = ["officeparser", "pdfjs-dist"];

/**
 * The parts of theirs that no import names, for `outputFileTracingIncludes` of what opens files: a PDF's fonts and
 * the canvas its pages are drawn on. Paths start at an app's folder.
 *
 * @public
 */
export const DOCUMENT_READER_FILES = [
  "../../packages/core/node_modules/pdfjs-dist/package.json",
  "../../node_modules/.pnpm/pdfjs-dist@*/node_modules/pdfjs-dist/{cmaps,standard_fonts,wasm}/**",
  "../../node_modules/.pnpm/pdfjs-dist@*/node_modules/@napi-rs/canvas",
  "../../node_modules/.pnpm/@napi-rs+canvas@*/node_modules/@napi-rs/**",
  "../../node_modules/.pnpm/@napi-rs+canvas-*@*/node_modules/@napi-rs/**",
];
