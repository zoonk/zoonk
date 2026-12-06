import { humanizeKey } from "@/lib/comparisons/words";
import { isJsonObject } from "@zoonk/utils/json";
import { type Html, html } from "./html";
import { richText } from "./rich-text";

const HEADING_KEYS = new Set(["kind", "template", "type"]);

/** Keys that only link parts together; a reader learns nothing from them. */
const HIDDEN_KEYS = new Set(["id"]);

function isEmpty(value: unknown): boolean {
  return (
    value === null ||
    value === undefined ||
    value === "" ||
    (Array.isArray(value) && value.length === 0)
  );
}

function isPrimitive(value: unknown): value is string | number | boolean {
  return ["string", "number", "boolean"].includes(typeof value);
}

function formatPrimitive(value: string | number | boolean): string {
  if (typeof value === "boolean") {
    return value ? "Yes" : "No";
  }

  return String(value);
}

function parseJson(text: string): unknown {
  const trimmed = text.trim();

  if (!trimmed.startsWith("{") && !trimmed.startsWith("[")) {
    return undefined;
  }

  try {
    return JSON.parse(trimmed);
  } catch {
    return undefined;
  }
}

function field(key: string, value: unknown): Html {
  if (key === "title" && typeof value === "string") {
    return html`<p class="title">${value}</p>`;
  }

  if (typeof value === "boolean" || typeof value === "number") {
    return html`<p class="meta">${humanizeKey(key)}: <b>${formatPrimitive(value)}</b></p>`;
  }

  const group = isJsonObject(value) || Array.isArray(value);

  return html`<div class="field">
    <p class="${group ? "label" : "meta"}">${humanizeKey(key)}</p>
    ${genericValue(value)}
  </div>`;
}

function fields(record: Record<string, unknown>, headingKey?: string): Html {
  const entries = Object.entries(record).filter(
    ([key, value]) => !isEmpty(value) && key !== headingKey && !HIDDEN_KEYS.has(key),
  );

  const [only] = entries;

  if (entries.length === 1 && only) {
    return genericValue(only[1]);
  }

  return html`${entries.map(([key, value]) => field(key, value))}`;
}

function heading(item: unknown): [string, string] | undefined {
  return isJsonObject(item)
    ? Object.entries(item).find(
        (entry): entry is [string, string] =>
          HEADING_KEYS.has(entry[0]) && typeof entry[1] === "string" && Boolean(entry[1].trim()),
      )
    : undefined;
}

function listItem(item: unknown, index: number): Html {
  const found = heading(item);
  const title = found ? `${index + 1} · ${humanizeKey(found[1])}` : `${index + 1}`;

  return html`<li>
    <p class="meta">${title}</p>
    ${isJsonObject(item) ? fields(item, found?.[0]) : genericValue(item)}
  </li>`;
}

function list(items: unknown[]): Html {
  if (items.every((item) => isPrimitive(item))) {
    return html`<ul>
      ${items.map((item) => html`<li>${typeof item === "string" ? richText(item) : formatPrimitive(item)}</li>`)}
    </ul>`;
  }

  return html`<ol class="items">
    ${items.map((item, index) => listItem(item, index))}
  </ol>`;
}

/** Any output as a person reads it: fields become labeled text, lists numbered items, JSON inside a string is opened. */
export function genericValue(value: unknown): Html {
  if (typeof value === "string") {
    const nested = parseJson(value);
    return nested === undefined ? richText(value) : genericValue(nested);
  }

  if (typeof value === "number" || typeof value === "boolean") {
    return html`<p>${formatPrimitive(value)}</p>`;
  }

  if (Array.isArray(value)) {
    return list(value);
  }

  if (isJsonObject(value)) {
    return fields(value);
  }

  return html``;
}
