const URL_QUERY = /[?&]url(?=&|$)/u;
const COMPILED = /\/\.page-styles\/[^/]+\.css$/u;

/**
 * Turbopack resolves loaders from the app, so every app that uses these rules lists
 * `@tailwindcss/turbopack`. A `.css?url` import compiles the sheet as a file of its own and gives
 * its address, for `PageStylesRoot` to link; the page sheets `writePageStyles` compiled are only
 * copied.
 */
export const tailwindRules = {
  "*.css": [
    { condition: { all: [{ query: URL_QUERY }, { path: COMPILED }] }, type: "asset" as const },
    {
      condition: { all: [{ query: URL_QUERY }, { not: { path: COMPILED } }] },
      loaders: ["@tailwindcss/turbopack"],
      type: "asset" as const,
    },
    { condition: { not: { query: URL_QUERY } }, loaders: ["@tailwindcss/turbopack"] },
  ],
};
