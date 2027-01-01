/** The guide's pages, in English only, in the order `llms.txt` lists them. */
export const DOC_SLUGS = [
  "index",
  "claude",
  "chatgpt",
  "grok",
  "muse",
  "antigravity",
  "command-line",
  "asking",
  "writing-lessons",
  "look",
  "your-website",
  "approving",
  "tools",
  "api",
] as const;

export type DocSlug = (typeof DOC_SLUGS)[number];

export function getDocPath<Slug extends DocSlug>(slug: Slug) {
  return slug === "index" ? ("/docs" as const) : (`/docs/${slug}` as const);
}

export function findDocByPath(path: string): DocSlug | null {
  return DOC_SLUGS.find((slug) => getDocPath(slug) === path) ?? null;
}
