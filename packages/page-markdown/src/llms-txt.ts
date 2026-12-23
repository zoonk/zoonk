import { type MarkdownGroup, type MarkdownSite } from "./site";

export type ListedPage = { description: string; title: string; url: string };

function getLine({ note, title, url }: { note?: string; title: string; url: string }): string {
  return `- [${title}](${url})${note ? `: ${note}` : ""}`;
}

/** The site's list for AI agents (llmstxt.org), from each page's own title and description. */
export function getLlmsTxt({
  getListed,
  site,
  summary,
}: {
  getListed: (group: MarkdownGroup) => ListedPage[];
  site: MarkdownSite;
  /** The home page's description, so its own line leaves it out. */
  summary: string;
}): string {
  const sections = site.groups.map((group) => {
    const pages = getListed(group).map(({ description, title, url }) =>
      getLine({
        note: description === summary ? undefined : description,
        title: title.replace(` | ${site.name}`, ""),
        url,
      }),
    );

    const links = (group.links ?? []).map((link) => getLine(link));
    return [`## ${group.title}`, "", ...pages, ...links].join("\n");
  });

  return `${[`# ${site.name}`, `> ${summary}`, ...sections].join("\n\n")}\n`;
}
