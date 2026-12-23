/** What a browser follows or loads, written with anything but a web page's or a mailbox's address. */
const ADDRESS =
  /(?:(?:form)?action|background|data|(?:xlink:)?href|ping|poster|src(?:set)?)[\t\n\f\r ]*=[\t\n\f\r ]*(?:["']|(?=[^\t\n\f\r >"']))(?!mailto:|https?:\/\/[\p{L}\p{N}])/giu;

const TAG_START = /<[a-z]/iu;
/** The only gaps in a tag: any other space, such as a no-break one, is part of a name or a value. */
const SPACE = /[\t\n\f\r ]/u;

/** Where a browser is in a tag, as the HTML standard's tokenizer names it. */
type State =
  | "afterName"
  | "beforeName"
  | "beforeValue"
  | "double"
  | "name"
  | "single"
  | "tag"
  | "unquoted";

const QUOTES: Partial<Record<State, string>> = { double: '"', single: "'" };

/** Where the next character of a tag leads; null ends it. */
function step(state: State, char: string): State | null {
  if (state in QUOTES) {
    return char === QUOTES[state] ? "beforeName" : state;
  }

  if (char === ">") {
    return null;
  }

  if (state === "beforeValue") {
    const quoted = char === "'" ? "single" : "unquoted";
    return SPACE.test(char) ? state : (char === '"' && "double") || quoted;
  }

  if (SPACE.test(char)) {
    return state === "name" || state === "afterName" ? "afterName" : "beforeName";
  }

  if (state === "unquoted") {
    return state;
  }

  if (char === "/") {
    return "beforeName";
  }

  if (char === "=" && (state === "name" || state === "afterName")) {
    return "beforeValue";
  }

  return state === "tag" ? state : "name";
}

/** Every tag that's open once `char` is read, by where a browser is in it, with whether it's unsafe. */
function readOn({
  char,
  isAddress,
  open,
}: {
  char: string;
  isAddress: boolean;
  open: ReadonlyMap<State, boolean>;
}): Map<State, boolean> | "unsafe" {
  const next = new Map<State, boolean>();

  for (const [state, isUnsafe] of char === "\0" ? [] : open) {
    const to = step(state, char);

    if (to === null && isUnsafe) {
      return "unsafe";
    }

    if (to !== null) {
      const startsAddress = isAddress && to === "name" && state !== "name";
      next.set(to, isUnsafe || startsAddress || next.get(to) === true);
    }
  }

  return next;
}

/**
 * Whether `text` has a tag, in any form a browser takes one, with an address that isn't a web
 * page's. `<` with no letter after it is a comparison, and a tag that never ends isn't one. Texts
 * are told apart by a NUL.
 *
 * A `<` can open a tag inside what another one would read as its own, so every reading goes on at
 * once: there are only as many as states, and the text is read once however many tags it starts.
 */
export function hasUnsafeTag(text: string): boolean {
  const addresses = new Set([...text.matchAll(ADDRESS)].map(({ index }) => index));

  if (addresses.size === 0) {
    return false;
  }

  let open = new Map<State, boolean>();

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index] ?? "";

    if (open.size > 0 || char === "<") {
      const next = readOn({ char, isAddress: addresses.has(index), open });

      if (next === "unsafe") {
        return true;
      }

      if (char === "<" && TAG_START.test(text.slice(index, index + 2))) {
        next.set("tag", next.get("tag") ?? false);
      }

      open = next;
    }
  }

  return false;
}
