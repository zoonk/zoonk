const OUR_AGENT = "zoonkbot";
/** https://www.rfc-editor.org/rfc/rfc9309#section-2.5 lets a reader stop somewhere. */
const MAX_RULES = 1000;

type Rule = { allow: boolean; path: string };

/** `rules` go from the longest to the shortest, an allow before a disallow as long. */
export type Robots = { rules: Rule[]; sitemaps: string[] };

type Group = { agents: string[]; isOpen: boolean; rules: Rule[] };

function readLine(line: string): { field: string; value: string } | null {
  const [content = ""] = line.split("#");
  const colon = content.indexOf(":");

  return colon === -1
    ? null
    : {
        field: content.slice(0, colon).trim().toLowerCase(),
        value: content.slice(colon + 1).trim(),
      };
}

function readGroups(lines: readonly { field: string; value: string }[]): Group[] {
  return lines.reduce<Group[]>((groups, { field, value }) => {
    const current = groups.at(-1);

    if (field === "user-agent") {
      if (current?.isOpen) {
        current.agents.push(value.toLowerCase());
      } else {
        groups.push({ agents: [value.toLowerCase()], isOpen: true, rules: [] });
      }
    }

    if ((field === "allow" || field === "disallow") && current) {
      current.isOpen = false;

      // An empty line allows everything, and still ends the list of agents.
      if (value) {
        current.rules.push({ allow: field === "allow", path: value });
      }
    }

    return groups;
  }, []);
}

/** https://www.rfc-editor.org/rfc/rfc9309 */
export function parseRobots(text: string): Robots {
  const lines = text.split("\n").flatMap((line) => readLine(line) ?? []);
  const groups = readGroups(lines);
  const ours = groups.filter((group) => group.agents.includes(OUR_AGENT));
  const chosen = ours.length > 0 ? ours : groups.filter((group) => group.agents.includes("*"));

  return {
    rules: chosen
      .flatMap((group) => group.rules)
      .slice(0, MAX_RULES)
      .toSorted((a, b) => b.path.length - a.path.length || Number(b.allow) - Number(a.allow)),
    sitemaps: lines.flatMap(({ field, value }) => (field === "sitemap" ? value : [])),
  };
}

/** Walks the rule's pieces instead of building a regular expression a site could make slow. */
function matchesRule({ path, rule }: { path: string; rule: Rule }): boolean {
  const isWhole = rule.path.endsWith("$");
  const [first = "", ...rest] = (isWhole ? rule.path.slice(0, -1) : rule.path).split("*");

  if (!path.startsWith(first)) {
    return false;
  }

  const last = rest.at(-1);

  const end = rest.reduce((position, piece) => {
    const found = position === -1 ? -1 : path.indexOf(piece, position);
    return found === -1 ? -1 : found + piece.length;
  }, first.length);

  if (end === -1) {
    return false;
  }

  if (!isWhole) {
    return true;
  }

  return last === undefined ? path === first : path.endsWith(last);
}

/** The first rule that names the address decides. */
export function isAllowed({ rules, url }: { rules: readonly Rule[]; url: string }): boolean {
  const { pathname, search } = new URL(url);

  const path = `${pathname}${search}`;
  return rules.find((rule) => matchesRule({ path, rule }))?.allow ?? true;
}
