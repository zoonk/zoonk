import { MARKDOWN_TYPE, getMarkdownUrl } from "@zoonk/page-markdown/site";
import { BLOG_URL } from "@zoonk/utils/url";

/** Tells an AI agent reading a page where its Markdown is. React moves it into the page's `<head>`. */
export function MarkdownLink({ path }: { path: string }) {
  return <link href={getMarkdownUrl(`${BLOG_URL}${path}`)} rel="alternate" type={MARKDOWN_TYPE} />;
}
