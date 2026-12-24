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
  "approving",
  "tools",
  "api",
] as const;

export type DocSlug = (typeof DOC_SLUGS)[number];
