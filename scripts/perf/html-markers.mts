type Element = { attributes: Map<string, string>; name: string; parent: Element | null };

const VOID = new Set(
  "area base br col embed hr img input link meta param source track wbr".split(" "),
);

const TAG =
  /<(?<close>\/)?(?<tag>[a-z][\w:-]*)(?=\s|\/?>)(?<attributes>(?:[^>"']|"[^"]*"|'[^']*')*)>/giu;

function readAttributes(text: string): Map<string, string> {
  const matches = text.matchAll(
    /(?<name>[^\s=/>]+)(?:\s*=\s*(?:"(?<double>[^"]*)"|'(?<single>[^']*)'|(?<unquoted>[^\s>]+)))?/gu,
  );

  return new Map(
    [...matches].map(({ groups }) => [
      groups?.name?.toLowerCase() ?? "",
      groups?.double ?? groups?.single ?? groups?.unquoted ?? "",
    ]),
  );
}

/** What's open once `name` closes: whatever holds the nearest one of that name. */
function close(open: Element | null, name: string): Element | null {
  for (let at = open; at; at = at.parent) {
    if (at.name === name) {
      return at.parent;
    }
  }

  return open;
}

/** Flight payloads, comments and quoted attribute values are not rendered heading/skeleton tags. */
function readElements(html: string): Element[] {
  const document = html.replaceAll(
    /<!--[\s\S]*?-->|<(?<inert>script|style|textarea|title)\b[^>]*>[\s\S]*?<\/\k<inert>\s*>/giu,
    "",
  );

  const elements: Element[] = [];
  const state: { open: Element | null } = { open: null };

  for (const { groups } of document.matchAll(TAG)) {
    const name = groups?.tag?.toLowerCase() ?? "";
    const attributes = groups?.attributes ?? "";

    if (groups?.close) {
      state.open = close(state.open, name);
    } else {
      const element = { attributes: readAttributes(attributes), name, parent: state.open };
      elements.push(element);
      state.open = VOID.has(name) || attributes.trimEnd().endsWith("/") ? state.open : element;
    }
  }

  return elements;
}

/**
 * Whether it's in what the app's frame keeps for people with a session (`SignedInOnly`), which no
 * visitor is shown. React sends a finished part (`S:1`) apart from the place it goes (`B:1`).
 */
function isSignedInOnly(element: Element, places: ReadonlyMap<string, Element>): boolean {
  const passed = new Set<Element>();
  let at: Element | null | undefined = element;

  while (at && !passed.has(at)) {
    passed.add(at);

    if (at.attributes.has("data-signed-in-only")) {
      return true;
    }

    const part: string | undefined = at.attributes.has("hidden")
      ? /^S:(?<part>.+)$/u.exec(at.attributes.get("id") ?? "")?.groups?.part
      : undefined;

    at = (part && places.get(`B:${part}`)) || at.parent;
  }

  return false;
}

export function htmlMarkers(html: string) {
  const elements = readElements(html);

  const places = new Map(
    elements.flatMap((element) => {
      const id = element.name === "template" ? element.attributes.get("id") : undefined;
      return id ? [[id, element] as const] : [];
    }),
  );

  return {
    headings: elements.filter(({ name }) => name === "h1").length,
    /** The ones a visitor can see. */
    skeletons: elements.filter(
      (element) =>
        element.attributes.get("data-slot") === "skeleton" && !isSignedInOnly(element, places),
    ).length,
  };
}
