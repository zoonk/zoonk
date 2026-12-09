/** Turbopack resolves loaders from the app, so every app that uses these rules lists `@tailwindcss/turbopack`. */
export const tailwindRules = { "*.css": { loaders: ["@tailwindcss/turbopack"] } };

/**
 * Vercel builds never restore their build cache (see `.github/DEPLOYMENTS.md`), so a Turbopack
 * cache written there only adds billed minutes to save and upload it. CI keeps it for E2E builds.
 */
export const turbopackFileSystemCacheForBuild = !process.env.VERCEL;
