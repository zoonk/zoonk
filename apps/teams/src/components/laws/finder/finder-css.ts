import { type AllLaws, FINDER_PLACES, FINDER_REGIONS, type FinderPlace } from "@/lib/law-finder";

export const FINDER_SLOT = "law-finder";
export const PLACE_NAME = "law-place";
/** Pressed, every kind of work shows. */
export const MORE_KINDS = "more-kinds";

const FINDER = `[data-slot="${FINDER_SLOT}"]`;
const HIDDEN = "{display:none}";

function toPlaceRules(place: FinderPlace): string[] {
  const here = `${FINDER}:has([value="${place}"]:checked)`;

  return [
    `${here} [data-place]:not([data-place="${place}"])${HIDDEN}`,
    `${here} [data-in]:not([data-in*="${place}"])${HIDDEN}`,
    ...FINDER_REGIONS[place].map(
      ({ code }) =>
        `${here}:has([value="${code}"]:checked) [data-in]:not([data-in~="${place}"],[data-in~="${code}"])${HIDDEN}`,
    ),
    // One that's picked stays in sight.
    `${here}:not(:has([value="${MORE_KINDS}"]:checked)) [data-first]:not([data-first~="${place}"],:has(:checked))${HIDDEN}`,
    // Until somebody says which one is theirs, only what's asked everywhere in the country.
    `${here}:has([data-place="${place}"] option[value=""]:checked) li[data-in]:not([data-in~="${place}"])${HIDDEN}`,
  ];
}

/** A law about some kinds of work, until one of them is picked. */
function toWorkRule(work: readonly string[]): string {
  const picked = work.map((activity) => `[value="${activity}"]:checked`).join(",");
  return `${FINDER}:not(:has(${picked})) [data-work="${work.join(" ")}"]${HIDDEN}`;
}

/**
 * Native controls and CSS pick what shows, so the whole list is in the page for somebody with no script and for a
 * search engine. Every rule only hides, so none has to win over another.
 */
export function getFinderCss({ advised, asked }: AllLaws): string {
  const kinds = new Map(
    [...asked, ...advised].flatMap(({ card: { work } }) =>
      work ? [[work.join(" "), work] as const] : [],
    ),
  );

  const rules = [
    // A law of some states says which only where nothing above hides the others'.
    `${FINDER} [data-slot="law-states"]${HIDDEN}`,
    ...FINDER_PLACES.flatMap((place) => toPlaceRules(place)),
    ...[...kinds.values()].map((work) => toWorkRule(work)),
  ];

  return `@supports selector(:has(*)){${rules.join("")}}`;
}
