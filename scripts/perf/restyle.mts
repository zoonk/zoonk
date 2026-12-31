import { AtRule, type Container, type Document, Rule, parse } from "postcss";

const GROUP_OPENERS = new Set(["(", "["]);
const GROUP_CLOSERS = new Set([")", "]"]);
const COMBINATORS = new Set([" ", ">", "+", "~"]);

/** The states an element added elsewhere can change: `:has()` around it, and the end of a list for the one it follows. */
const SHARED_STATES = /:has\(|:(?:last|only)-(?:child|of-type)/u;

type Part = { combinator: string; compound: string };

/** Splits where `isBreak` says, outside parentheses and brackets. */
function splitOutside(text: string, isBreak: (letter: string) => boolean) {
  const parts = [{ before: "", text: "" }];
  let depth = 0;

  for (const letter of text) {
    if (GROUP_OPENERS.has(letter)) {
      depth += 1;
    } else if (GROUP_CLOSERS.has(letter)) {
      depth -= 1;
    }

    if (depth === 0 && isBreak(letter)) {
      parts.push({ before: letter, text: "" });
    } else {
      const last = parts.at(-1);

      if (last) {
        last.text += letter;
      }
    }
  }

  return parts;
}

function splitList(selectors: string) {
  return splitOutside(selectors, (letter) => letter === ",").map(({ text }) => text.trim());
}

/** A selector's compounds, each with the combinator before it. */
function splitCompounds(selector: string): Part[] {
  return splitOutside(
    selector.replaceAll(/\s*(?<combinator>[>+~])\s*/gu, "$<combinator>").trim(),
    (letter) => COMBINATORS.has(letter),
  )
    .map(({ before, text }) => ({ combinator: before, compound: text }))
    .filter(({ compound }) => compound !== "");
}

/** The selector lists inside a compound's `:is()`, `:where()` or `:not()`. */
function listsInside(compound: string, names: string) {
  return splitOutside(compound, (letter) => letter === ":").flatMap(({ text }) => {
    const list = new RegExp(`^(?:${names})\\((?<list>.*)\\)`, "su").exec(text)?.groups?.list;
    return list === undefined ? [] : [splitList(list)];
  });
}

/** What the browser looks an element up by: a class, an id, the focus or its first attribute. Nearly every element has a `data-slot`. */
function isNamed(compound: string): boolean {
  const [own = "", ...states] = splitOutside(compound, (letter) => letter === ":").map(
    ({ text }) => text,
  );

  const outside = [own, ...states.map((state) => state.replace(/^[\w-]*(?:\(.*\))?/su, ""))].join(
    "",
  );

  if (/[.#]/u.test(outside.replaceAll(/\[[^\]]*\]/gu, ""))) {
    return true;
  }

  const attribute = /\[\s*(?<name>[\w-]+)/u.exec(outside)?.groups?.name;

  if (attribute) {
    return attribute !== "data-slot" && attribute !== "class";
  }

  return (
    (own === "" && states.some((state) => state === "focus" || state === "focus-visible")) ||
    listsInside(compound, "is|where").some((list) =>
      list.every((selector) => isNamed(splitCompounds(selector).at(-1)?.compound ?? "")),
    )
  );
}

function restylesWidely(selector: string): boolean {
  const parts = splitCompounds(selector);
  const from = parts.findIndex(({ compound }) => SHARED_STATES.test(compound));

  const reachesInside =
    from !== -1 &&
    parts.slice(from + 1).some(({ combinator }) => combinator === " " || combinator === ">");

  return (
    (reachesInside && !isNamed(parts.at(-1)?.compound ?? "")) ||
    parts.some(({ compound }) =>
      listsInside(compound, "is|where|not").some((list) =>
        list.some((item) => restylesWidely(item)),
      ),
    )
  );
}

/** Whether it sets anything itself, a condition nested in it included. */
function declares(container: Container): boolean {
  return (container.nodes ?? []).some(
    (node) => node.type === "decl" || (node.type === "atrule" && declares(node)),
  );
}

function isPrintOnly(rule: Rule) {
  let node: Container | Document | undefined = rule.parent;

  while (node) {
    if (node instanceof AtRule && node.name === "media" && node.params === "print") {
      return true;
    }

    node = node.parent;
  }

  return false;
}

function resolveNesting(rule: Rule) {
  let selector = rule.selector;
  let node: Container | Document | undefined = rule.parent;

  while (node) {
    if (node instanceof Rule) {
      const outer = `:is(${node.selector})`;

      selector = splitList(selector)
        .map((item) => (item.includes("&") ? item.replaceAll("&", outer) : `${outer} ${item}`))
        .join(", ");
    }

    node = node.parent;
  }

  return selector.replaceAll(/\\(?:[\da-f]{1,6}\s?|.)/giu, "_").replaceAll(/\s+/gu, " ");
}

/**
 * Chromium keeps one list for the whole page of what any `:has()` or `:last-child` styles under it. Each element
 * added to a page restyles everything on the list, so one `:has(…) *` makes every opening menu,
 * sheet and toast restyle the page. A rule that ends in a class adds only that class.
 */
export function restyleProblems(sheets: { css: string; where: string }[]) {
  const found = new Map<string, string>();

  for (const { css, where } of sheets) {
    parse(css).walkRules((rule) => {
      const name = rule.selector.replaceAll(/\s+/gu, " ");

      if (
        declares(rule) &&
        !found.has(name) &&
        !isPrintOnly(rule) &&
        splitList(resolveNesting(rule)).some((selector) => restylesWidely(selector))
      ) {
        found.set(name, where);
      }
    });
  }

  return [...found].map(
    ([name, where]) =>
      `${where} has "${name}", which makes the browser restyle the whole page each time a menu, a sheet or a toast opens. Give what the :has() or :last-child styles under it a class of its own and end the selector with that class, or put group-has-* on that element.`,
  );
}
