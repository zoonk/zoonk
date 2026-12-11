const URL_QUERY = /[?&]url(?=&|$)/u;

/**
 * Turbopack resolves loaders from the app, so every app that uses these rules lists
 * `@tailwindcss/turbopack`. A `.css?url` import compiles the sheet as a file of its own and gives
 * its address, for `PageStylesRoot` to link.
 */
export const tailwindRules = {
  "*.css": [
    {
      condition: { query: URL_QUERY },
      loaders: ["@tailwindcss/turbopack"],
      type: "asset" as const,
    },
    { condition: { not: { query: URL_QUERY } }, loaders: ["@tailwindcss/turbopack"] },
  ],
};
