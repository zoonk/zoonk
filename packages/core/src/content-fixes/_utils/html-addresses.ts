/** What a browser follows or loads, written with anything but a web page's or a mailbox's address. */
const ADDRESS =
  /(?:(?:form)?action|background|data|(?:xlink:)?href|ping|poster|src(?:set)?)[\t\n\f\r ]*=[\t\n\f\r ]*(?:["']|(?=[^\t\n\f\r >"']))(?!mailto:|https?:\/\/[\p{L}\p{N}])/giu;

/**
 * What can hold one of those: every element that takes such an attribute in HTML, SVG or MathML,
 * old ones included. A browser does nothing with it on any other name, such as the `y` of `x<y`.
 */
const TAG_START = new RegExp(
  `<(?:${[
    "a|applet|area|audio|base|bgsound|body|button|embed|form|frame|iframe|image|img|input|link",
    "object|portal|script|source|t(?:able|body|d|foot|h|head|r)|track|video",
    "animate(?:color|motion|transform)?|cursor|discard|feimage|filter|font-face-uri|glyphref",
    "lineargradient|mpath|pattern|radialgradient|set|textpath|tref|use",
    "m(?:ath|action|enclose|error|fenced|frac|glyph|i|multiscripts|n|o|over|padded|phantom|root)",
    "m(?:row|s|space|sqrt|style|sub|subsup|sup|table|td|text|tr|under|underover)|semantics",
  ].join("|")})(?=[\\t\\n\\f\\r />])`,
  "giu",
);

/** The only gaps in a tag: any other space, such as a no-break one, is part of a name or a value. */
const SPACE = /[\t\n\f\r ]/u;

/** Where a browser is in a tag, as the HTML standard's tokenizer names it. */
const STATES = [
  "tag",
  "beforeName",
  "name",
  "afterName",
  "beforeValue",
  "double",
  "single",
  "unquoted",
] as const;

type State = (typeof STATES)[number];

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

  return char === "=" && (state === "name" || state === "afterName") ? "beforeValue" : "name";
}

/** No state sits at this place, so a tag that ends leads there. */
const END = STATES.length;
const [TAG, NAME] = [STATES.indexOf("tag"), STATES.indexOf("name")];

function readSteps(char: string): number[] {
  return STATES.map((state) => {
    const to = step(state, char);
    return to === null ? END : STATES.indexOf(to);
  });
}

/** Every step worked out once, since a request holds millions of characters. */
const STEPS = new Map(
  ["\t", "\n", "\f", "\r", " ", '"', "'", ">", "/", "="].map((char) => [char, readSteps(char)]),
);

const ANY_OTHER = readSteps("a");

const [ADDRESS_STARTS, TAG_NAME_ENDS] = [1, 2];
const [OPEN, UNSAFE] = [1, 2];

function markPlaces(text: string): Uint8Array {
  const marks = new Uint8Array(text.length);

  for (const { index } of text.matchAll(ADDRESS)) {
    marks[index] = ADDRESS_STARTS;
  }

  for (const { 0: tag, index } of text.matchAll(TAG_START)) {
    marks[index + tag.length - 1] = TAG_NAME_ENDS;
  }

  return marks;
}

/**
 * Whether `text` has a tag, in any form a browser takes one, with an address that isn't a web
 * page's. A tag that never ends isn't one. Texts are told apart by a NUL.
 *
 * A `<` can open a tag inside what another one would read as its own, so every reading goes on at
 * once: there are only as many as states, and the text is read once however many tags it starts.
 */
export function hasUnsafeTag(text: string): boolean {
  if (text.search(ADDRESS) === -1) {
    return false;
  }

  const marks = markPlaces(text);
  let open = new Uint8Array(END);
  let next = new Uint8Array(END);

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index] ?? "";
    const steps = STEPS.get(char) ?? ANY_OTHER;
    next.fill(0);

    // A text ends with all that's open in it.
    if (char === "\0") {
      open.fill(0);
    }

    for (let state = 0; state < END; state += 1) {
      const reading = open[state] ?? 0;
      const to = steps[state] ?? END;

      if (reading === UNSAFE && to === END) {
        return true;
      }

      if (reading > 0 && to !== END) {
        const startsAddress = marks[index] === ADDRESS_STARTS && to === NAME && state !== NAME;
        next[to] = Math.max(next[to] ?? 0, startsAddress ? UNSAFE : reading);
      }
    }

    if (marks[index] === TAG_NAME_ENDS) {
      next[TAG] = OPEN;
    }

    [open, next] = [next, open];
  }

  return false;
}
