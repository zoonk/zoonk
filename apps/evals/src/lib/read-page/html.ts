/**
 * Markup that is already escaped, so `html` inserts it as is. Only `raw` and `html` make one, so no
 * value parsed from a model's output can pass as trusted markup.
 */
export class Html {
  readonly markup: string;

  constructor(markup: string) {
    this.markup = markup;
  }
}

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

/** Anything else a renderer was handed, such as an object where a model wrote the wrong shape, is shown as escaped JSON. */
function toMarkup(value: unknown): string {
  if (value === false || value === null || value === undefined) {
    return "";
  }

  if (value instanceof Html) {
    return value.markup;
  }

  if (Array.isArray(value)) {
    return value.map((item: unknown) => toMarkup(item)).join("");
  }

  return escapeHtml(typeof value === "string" ? value : JSON.stringify(value));
}

export function raw(markup: string): Html {
  return new Html(markup);
}

/**
 * Escapes every interpolated value unless it is already `Html`, so a model's output can never
 * open a tag or end a script.
 */
export function html(strings: TemplateStringsArray, ...values: Value[]): Html {
  return raw(strings.reduce((out, part, index) => out + toMarkup(values[index - 1]) + part));
}
