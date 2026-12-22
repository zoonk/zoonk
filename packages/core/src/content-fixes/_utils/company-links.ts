import { isJsonObject } from "@zoonk/utils/json";
import { keepAllowedMarkdownLinks } from "@zoonk/utils/markdown-links";
import { isWebUrl } from "@zoonk/utils/web-url";

/** A field that holds an address goes by one of these names, whoever adds the next one. */
const ADDRESS_FIELD = /(?:href|link|ur[il]|website)s?$/iu;

/** What Markdown or HTML could turn into a link; plain prose skips the parser. */
const LINK_SYNTAX = /\]\s*[(:[]|<|:\/\/|www\./iu;

const HTML_TARGET =
  /\b(?:action|data|href|src|srcset)\s*=\s*(?:"(?<double>[^"]*)"|'(?<single>[^']*)'|(?<bare>[^\s>]+))/giu;

function isSafeTarget(href: string): boolean {
  return isWebUrl(href) || (/^mailto:/iu.test(href) && URL.canParse(href));
}

function findUnsafeTarget(text: string): string | null {
  if (!LINK_SYNTAX.test(text)) {
    return null;
  }

  const targets = [...text.matchAll(HTML_TARGET)].map(
    ({ groups }) => groups?.double ?? groups?.single ?? groups?.bare ?? "",
  );

  keepAllowedMarkdownLinks({
    isAllowed: (href) => {
      targets.push(href);
      return true;
    },
    markdown: text,
  });

  return targets.find((href) => !isSafeTarget(href)) ?? null;
}

/**
 * Refuses an address that isn't a plain web page, in a field that holds one or behind a link in any
 * text, since people click what a company or its AI writes. It reads the whole change before its
 * handler does, so a new field is covered without doing anything.
 */
export function companyLinkProblem(value: unknown, field = ""): string | null {
  if (typeof value === "string") {
    if (ADDRESS_FIELD.test(field) && !isWebUrl(value.trim())) {
      return `${field} must be a web address that starts with https://.`;
    }

    return findUnsafeTarget(value) === null ? null : "Links go only to web pages (https://).";
  }

  const entries = Array.isArray(value)
    ? value.map((entry) => [field, entry] as const)
    : Object.entries(isJsonObject(value) ? value : {});

  return (
    entries
      .map(([key, entry]) => companyLinkProblem(entry, key))
      .find((problem) => problem !== null) ?? null
  );
}
