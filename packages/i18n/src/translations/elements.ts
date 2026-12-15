import {
  type MessageFormatElement,
  type PluralElement,
  type SelectElement,
  TYPE,
  parse,
} from "@formatjs/icu-messageformat-parser";

/** Web catalogs hold ICU, but Apple and Android hold a string without arguments as plain text, where ICU quotes would show. */
const ICU_QUOTE = /'[{}'#]/u;

export function tryParse({ message, ignoreTag }: { message: string; ignoreTag: boolean }) {
  try {
    return parse(message, { captureLocation: true, ignoreTag });
  } catch {
    return null;
  }
}

/**
 * Web messages mark parts of their text with tags (`<link>{publisher}</link>`); text where a `<` isn't a tag
 * reads as plain text.
 */
export function parseMessage(message: string) {
  if (ICU_QUOTE.test(message)) {
    return null;
  }

  return tryParse({ ignoreTag: false, message }) ?? tryParse({ ignoreTag: true, message });
}

export function isBranching(
  element: MessageFormatElement,
): element is PluralElement | SelectElement {
  return element.type === TYPE.plural || element.type === TYPE.select;
}

/** `{name, number}` without a style formats like an argument does on Apple and Android. */
export function isPlainNumber(element: MessageFormatElement) {
  return element.type === TYPE.number && !element.style;
}

export function isNamed(element: MessageFormatElement) {
  return (
    element.type === TYPE.argument ||
    element.type === TYPE.number ||
    element.type === TYPE.date ||
    element.type === TYPE.time
  );
}

export function branchesOf(element: PluralElement | SelectElement) {
  return Object.values(element.options).map((option) => option.value);
}

export function walk(
  elements: MessageFormatElement[],
  visit: (element: MessageFormatElement, plural: PluralElement | undefined) => void,
  plural?: PluralElement,
) {
  for (const element of elements) {
    visit(element, plural);

    if (isBranching(element)) {
      const inner = element.type === TYPE.plural ? element : plural;

      for (const branch of branchesOf(element)) {
        walk(branch, visit, inner);
      }
    }

    if (element.type === TYPE.tag) {
      walk(element.children, visit, plural);
    }
  }
}

export function selectorsOf(elements: MessageFormatElement[]) {
  const selectors: (PluralElement | SelectElement)[] = [];

  walk(elements, (element) => {
    if (isBranching(element)) {
      selectors.push(element);
    }
  });

  return selectors;
}
