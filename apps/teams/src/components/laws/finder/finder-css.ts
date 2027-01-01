import { FINDER_PLACES, type FinderPlace, type LawsIn, toPlaceCode } from "@/lib/law-finder";

export const FINDER_SLOT = "law-finder";
export const PLACE_NAME = "law-place";

const FINDER = `[data-slot="${FINDER_SLOT}"]`;

function hide(what: string, unless: string) {
  return `${FINDER}:not(:has(${unless})) ${what}{display:none}`;
}

function toPlaceRules(place: FinderPlace, { advised, asked, regions }: LawsIn): string[] {
  const here = `[data-place="${place}"]`;
  const isPicked = (code: string) => `${here} option[value="${code}"]:checked`;

  const kinds = new Set([...asked, ...advised].flatMap(({ card }) => card.work?.join(" ") ?? []));

  return [
    hide(here, `[name="${PLACE_NAME}"][value="${place}"]:checked`),
    ...regions.map((region) => {
      const code = toPlaceCode(region);
      return `${FINDER}:has(${isPicked(code)}) ${here} [data-in]:not([data-in~="${code}"]){display:none}`;
    }),
    // Its states are on a law only until somebody says which one is theirs.
    `${FINDER}:has(${here} option:not([value=""]):checked) ${here} [data-slot="law-states"]{display:none}`,
    ...[...kinds].map((kind) =>
      hide(
        `${here} [data-work="${kind}"]`,
        kind
          .split(" ")
          .map((work) => `${here} [value="${work}"]:checked`)
          .join(","),
      ),
    ),
  ];
}

/**
 * Native controls and CSS pick what shows, so the whole list is in the page for somebody with no script and for a
 * search engine. Every rule only hides, so none has to win over another.
 */
export function getFinderCss(found: Readonly<Record<FinderPlace, LawsIn>>): string {
  const rules = FINDER_PLACES.flatMap((place) => toPlaceRules(place, found[place]));
  return `@supports selector(:has(*)){${rules.join("")}}`;
}
