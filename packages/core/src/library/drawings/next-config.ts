/**
 * What draws a lesson finds these as it runs, which no import names, for `outputFileTracingIncludes`
 * of whatever makes lessons: the page's scripts and fonts, the app's styles a drawing is laid out
 * with, our own pictures of people, and the browser made for a server without one. Paths start at an
 * app's folder.
 *
 * @public
 */
export const DRAWING_FILES = [
  "../../packages/core/src/library/drawings/page/{fonts,scripts}/**/*",
  "../../packages/core/src/library/icons/people/*.webp",
  "../../packages/ui/src/styles/*.css",
  "../../packages/core/node_modules/{@sparticuz/chromium,playwright-core,quickjs-wasi,tailwindcss}/package.json",
  "../../node_modules/.pnpm/@sparticuz+chromium@*/node_modules/@sparticuz/chromium/{bin,build}/**",
  "../../node_modules/.pnpm/playwright-core@*/node_modules/playwright-core/{*.js,*.json,lib/**}",
  "../../node_modules/.pnpm/tailwindcss@*/node_modules/tailwindcss/*.css",
];

/** Both find their own parts as they run, which a bundle can't follow. @public */
export const DRAWING_PACKAGES = ["@sparticuz/chromium", "playwright-core"];
