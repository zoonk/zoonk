import { type Token, type Tokens, marked } from "marked";
import { type DocSlug, findDocByPath } from "./slugs";

type DocGroup = { pages: { name: string; slug: DocSlug }[]; title: string };

function isHeading(token: Token): token is Tokens.Heading {
  return token.type === "heading";
}

function isLink(token: Token): token is Tokens.Link {
  return token.type === "link";
}

function isList(token: Token): token is Tokens.List {
  return token.type === "list";
}

/** Every link in a token, however deep. */
function getLinks(token: Token): Tokens.Link[] {
  if (isLink(token)) {
    return [token];
  }

  if (isList(token)) {
    return token.items.flatMap((item) => getLinks(item));
  }

  return "tokens" in token ? (token.tokens ?? []).flatMap((part) => getLinks(part)) : [];
}

/** The guide's pages as its first page lists them: the links under each of its headings. */
export function getDocMap(index: string): DocGroup[] {
  const groups: DocGroup[] = [];

  for (const token of marked.lexer(index)) {
    if (isHeading(token) && token.depth === 2) {
      groups.push({ pages: [], title: token.text });
    } else {
      const pages = getLinks(token).flatMap(({ href, text }) => {
        const slug = findDocByPath(href);
        return slug ? [{ name: text, slug }] : [];
      });

      groups.at(-1)?.pages.push(...pages);
    }
  }

  return groups.filter(({ pages }) => pages.length > 0);
}
