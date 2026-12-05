/** Markup that is already escaped, so `html` inserts it as is. */
export type Html = { readonly markup: string };

type Value = Html | string | number | false | null | undefined | readonly Value[];

const ESCAPES: Record<string, string> = {
  '"': "&quot;",
  "&": "&amp;",
  "'": "&#39;",
  "<": "&lt;",
  ">": "&gt;",
};

function escapeHtml(text: string): string {
  return text.replaceAll(/["&'<>]/gu, (character) => ESCAPES[character] ?? character);
}

function isHtml(value: Value): value is Html {
  return typeof value === "object" && value !== null && "markup" in value;
}

function toMarkup(value: Value): string {
  if (value === false || value === null || value === undefined) {
    return "";
  }

  if (typeof value === "string") {
    return escapeHtml(value);
  }

  if (typeof value === "number") {
    return String(value);
  }

  if (isHtml(value)) {
    return value.markup;
  }

  return value.map((item: Value) => toMarkup(item)).join("");
}

export function raw(markup: string): Html {
  return { markup };
}

/**
 * Escapes every interpolated value unless it is already `Html`, so a model's output can never
 * open a tag or end a script.
 */
export function html(strings: TemplateStringsArray, ...values: Value[]): Html {
  return raw(strings.reduce((out, part, index) => out + toMarkup(values[index - 1]) + part));
}
