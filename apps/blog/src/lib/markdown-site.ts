import { type MarkdownSite } from "@zoonk/page-markdown/site";
import { BLOG_URL, SITE_URL } from "@zoonk/utils/url";
import posts from "../app/posts.json" with { type: "json" };

/**
 * The public pages an AI agent reads as Markdown (`@zoonk/page-markdown`), and `llms.txt`'s list.
 * @lintignore `next.config.ts` and the build script read it.
 */
export const MARKDOWN_SITE: MarkdownSite = {
  groups: [
    {
      links: [{ note: "the app the posts are about", title: "Zoonk", url: `${SITE_URL}/llms.txt` }],
      pages: [{ path: "/" }],
      title: "Pages",
    },
    { pages: posts.map(({ id }) => ({ path: `/${id}` })), title: "Posts, newest first" },
  ],
  name: "Zoonk Blog",
  starts: [],
  url: BLOG_URL,
  without: [],
};
