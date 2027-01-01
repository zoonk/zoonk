import { type ProductPlace } from "@zoonk/core/library/steps/contract/product-screen-schemas";

const MODIFIER = /^(?:alt|cmd|command|control|ctrl|meta|option|shift)-(?=.)/iu;

/** `Ctrl+Enter` and `Ctrl-C` are two keys each, and `+` is one. */
export const readKeys = (keys: string): string[] =>
  keys
    .replace(MODIFIER, (modifier) => `${modifier.slice(0, -1)}+`)
    .split(/(?<=.)\+(?=.)/u)
    .map((key) => key.trim())
    .filter(Boolean);

const ADDRESS = /^(?:https?:\/\/|\/|localhost\b|[\w-]+(?:\.[\w-]+)+\/)/iu;
const FILE = /^[^\s]*\.[a-z\d]{1,8}$/iu;

/** What a name opens, which says how it's drawn. */
export type Opened = "address" | "file" | "page";

export function toOpened(label: string): Opened {
  if (ADDRESS.test(label)) {
    return "address";
  }

  return FILE.test(label) ? "file" : "page";
}

/** The same in words, for what reads text alone: “Settings › Who can see it: Everyone”. */
export const writePlace = ({ label, path, value }: ProductPlace): string =>
  [...path, value ? `${label}: ${value}` : label].join(" › ");
