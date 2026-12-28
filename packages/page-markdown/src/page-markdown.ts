import { type Element } from "hast";
import { fromHtml } from "hast-util-from-html";
import { toMdast } from "hast-util-to-mdast";
import { type RootContent } from "mdast";
import { gfmToMarkdown } from "mdast-util-gfm";
import { toMarkdown } from "mdast-util-to-markdown";
import { element, findAll, getAttribute, getText, isElement } from "./html";
import { getReadable } from "./readable";
import { MARKDOWN_TYPE, type MarkdownSite } from "./site";

export type PublicPage = {
  /** A post's own text, without what the page adds after it, or everything the page says. */
  content: Element | null;
  description: string | null;
  isIndexed: boolean;
  /** Of its text, which a legal page keeps in one language wherever it's read. */
  language: string | null;
  /** Where the page's HTML says its Markdown is. */
  markdownUrl: string | null;
  title: string | null;
};

const SCRIPTS = /<script\b.*?<\/script>/gsu;
const AROUND_MAIN = /(?<=<\/head>).*?(?=<main\b)|(?<=<\/main>).*/gsu;

/** The head and `<main>`, a fifth of a page's HTML: the rest is scripts and what's around every page. */
export function readPublicPage(html: string): PublicPage {
  const tree = fromHtml(html.replaceAll(SCRIPTS, "").replaceAll(AROUND_MAIN, ""));
  const byTag = (tag: string) => findAll(tree, ({ tagName }) => tagName === tag);
  const metas = byTag("meta");

  const getMeta = (name: string) =>
    getAttribute(
      metas.find((meta) => meta.properties.name === name),
      "content",
    );

  const [title] = byTag("title");
  const [root] = byTag("html");
  const [main] = byTag("main");
  const [article] = main ? findAll(main, ({ tagName }) => tagName === "article") : [];
  const alternate = byTag("link").find(({ properties }) => properties.type === MARKDOWN_TYPE);

  return {
    content: article ?? main ?? null,
    description: getMeta("description"),
    isIndexed: !getMeta("robots")?.includes("noindex"),
    language: getAttribute(article, "lang") ?? getAttribute(root, "lang"),
    markdownUrl: getAttribute(alternate, "href"),
    title: title ? getText(title) : null,
  };
}

/** A link in full, since whoever reads the file may have only the file. */
function withFullLinks(node: Element, pageUrl: string): Element {
  const href = getAttribute(node, "href");

  return {
    ...node,
    children: node.children.map((child) =>
      isElement(child) ? withFullLinks(child, pageUrl) : child,
    ),
    properties: href
      ? { ...node.properties, href: new URL(href, pageUrl).toString() }
      : node.properties,
  };
}

/**
 * A link that starts something, moves within the page, or opens a screen already filled in (its
 * address has a query) is a button to whoever reads the page.
 */
function isAction({ href, pageUrl, site }: { href: string; pageUrl: string; site: MarkdownSite }) {
  const url = new URL(href, pageUrl);
  const language = site.locales?.find((locale) => url.pathname.startsWith(`/${locale}/`));
  const path = language ? url.pathname.slice(language.length + 1) : url.pathname;

  return (
    href.startsWith("#") ||
    (url.origin === site.url && (url.search !== "" || site.starts.includes(path)))
  );
}

/** A title over what was drawn or pressed has nothing left under it. */
function isTitleOfNothing(node: RootContent, next: RootContent | undefined): boolean {
  return (
    node.type === "heading" &&
    node.depth > 1 &&
    (!next || (next.type === "heading" && next.depth <= node.depth))
  );
}

/** The words of a page as Markdown. */
export function getPageMarkdown({
  content,
  pageUrl,
  site,
}: {
  content: Element;
  pageUrl: string;
  site: MarkdownSite;
}): string {
  const readable = getReadable(content.children, (href) => isAction({ href, pageUrl, site }));

  const tree = toMdast({
    children: [withFullLinks(element("div", readable), pageUrl)],
    type: "root",
  });

  const children = tree.type === "root" ? tree.children : [];
  const kept = children.filter((node, index) => !isTitleOfNothing(node, children[index + 1]));

  return toMarkdown(
    { children: kept, type: "root" },
    { bullet: "-", extensions: [gfmToMarkdown({ tablePipeAlign: false })], rule: "-" },
  );
}
