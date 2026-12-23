import { type MarkdownSite } from "@zoonk/page-markdown/site";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { SCHOOLS_URL } from "@zoonk/utils/url";

/**
 * The public pages an AI agent reads as Markdown (`@zoonk/page-markdown`), and `llms.txt`'s list.
 * @lintignore `next.config.ts` and the build script read it.
 */
export const MARKDOWN_SITE: MarkdownSite = {
  groups: [{ pages: [{ path: "/" }], title: "Pages" }],
  locales: SUPPORTED_LOCALES,
  name: "Zoonk for Schools",
  starts: [],
  url: SCHOOLS_URL,
  without: ["/today"],
};
