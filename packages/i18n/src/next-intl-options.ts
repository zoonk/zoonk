/**
 * `extract` compiles `useExtracted` calls, which a production build can't run without.
 * `eloqnt extract` (`pnpm i18n:extract`) writes the catalogs, so with no `locales` the app only
 * reads them. Development skips precompiling, so a string the catalogs don't have yet still fills
 * in its placeholders.
 */
export function getNextIntlOptions(catalogPaths: string[]) {
  return {
    experimental: {
      extract: { path: "./messages" },
      messages: {
        format: "po" as const,
        locales: [],
        path: catalogPaths,
        precompile: process.env.NODE_ENV !== "development",
        sourceLocale: "en",
      },
      srcPath: "./src",
    },
    requestConfig: "./src/i18n/request.ts",
  };
}
