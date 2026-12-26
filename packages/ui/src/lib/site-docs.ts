import { type Token, type Tokens, marked } from "marked";
import { type Metadata } from "next";

export const FIRST_DOC = "index";

export type DocGroup = { pages: { name: string; slug: string }[]; title: string };

export function getDocPath<const Slug extends string>(slug: Slug) {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- What the two branches return, said of the slug's own type.
  return (slug === FIRST_DOC ? "/docs" : `/docs/${slug}`) as Slug extends typeof FIRST_DOC
    ? "/docs"
    : `/docs/${Slug}`;
}

export function findDocByPath<Slug extends string>(
  slugs: readonly Slug[],
  path: string,
): Slug | null {
  return slugs.find((slug) => getDocPath(slug) === path) ?? null;
}

/** `/docs/index` isn't one. */
export function findDocSlug<Slug extends string>(
  slugs: readonly Slug[],
  segments: readonly string[] | undefined,
): Slug | null {
  return findDocByPath(slugs, segments ? `/docs/${segments.join("/")}` : "/docs");
}

/** A guide is in English in every language, so each page is one address in search. */
export function getDocMetadata({
  markdown,
  site,
  slug,
}: {
  markdown: string;
  site: string;
  slug: string;
}): Metadata {
  const [, title = ""] = /^# (?<title>.+)$/mu.exec(markdown) ?? [];
  const [, lead = ""] = /^# .+\n+(?<lead>[^#\n].*)$/mu.exec(markdown) ?? [];

  return {
    alternates: {
      canonical: new URL(getDocPath(slug), site).toString(),
      types: { "text/markdown": new URL(`/docs/${slug}.md`, site).toString() },
    },
    description: lead.replaceAll(/[*`]|\[|\]\([^)]*\)/gu, ""),
    title,
  };
}

function isHeading(token: Token): token is Tokens.Heading {
  return token.type === "heading";
}

function isLink(token: Token): token is Tokens.Link {
  return token.type === "link";
}

function isList(token: Token): token is Tokens.List {
  return token.type === "list";
}

function getLinks(token: Token): Tokens.Link[] {
  if (isLink(token)) {
    return [token];
  }

  if (isList(token)) {
    return token.items.flatMap((item) => getLinks(item));
  }

  return "tokens" in token ? (token.tokens ?? []).flatMap((part) => getLinks(part)) : [];
}

export function getDocMap(slugs: readonly string[], index: string): DocGroup[] {
  const groups: DocGroup[] = [];

  for (const token of marked.lexer(index)) {
    if (isHeading(token) && token.depth === 2) {
      groups.push({ pages: [], title: token.text });
    } else {
      const pages = getLinks(token).flatMap(({ href, text }) => {
        const slug = findDocByPath(slugs, href);
        return slug ? [{ name: text, slug }] : [];
      });

      groups.at(-1)?.pages.push(...pages);
    }
  }

  return groups.filter(({ pages }) => pages.length > 0);
}
