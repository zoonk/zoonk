import { normalizeIdentityText } from "@zoonk/utils/identity-key";
import { normalizeString } from "@zoonk/utils/string";

export function matchAreas({
  areas,
  values,
}: {
  areas: readonly string[];
  values: readonly string[] | null;
}): string[] {
  const known = new Map(areas.map((area) => [normalizeString(area), area]));

  return [
    ...new Set(
      (values ?? []).flatMap((value) => {
        const area = known.get(normalizeString(value));
        return area ? [area] : [];
      }),
    ),
  ];
}

export function matchNamedAreas({
  areas,
  exclude,
  request,
  values,
}: Parameters<typeof matchAreas>[0] & { exclude: string; request?: string }) {
  const text = `-${normalizeIdentityText(request ?? "")}-`;

  return matchAreas({ areas, values }).filter(
    (area) => area !== exclude && text.includes(`-${normalizeIdentityText(area)}-`),
  );
}

const MIN_WORD_LENGTH = 4;

function toWords(text: string): string[] {
  return normalizeIdentityText(text).split("-");
}

/** Where the request says the words, as a whole-word match, or null when it doesn't. */
function findWords({ request, words }: { request: string; words: string }): number | null {
  const at = `-${normalizeIdentityText(request)}-`.indexOf(`-${normalizeIdentityText(words)}-`);
  return at === -1 ? null : at;
}

/**
 * Where the request first names an area by a word no other area's name has, such as "humanas" for
 * Ciências Humanas next to Ciências da Natureza, or null when it doesn't.
 */
function findAreaMention({
  area,
  areas,
  request,
}: {
  area: string;
  areas: readonly string[];
  request: string;
}): number | null {
  const shared = new Set(
    areas.filter((other) => other !== area).flatMap((other) => toWords(other)),
  );

  const found = toWords(area)
    .filter((word) => word.length >= MIN_WORD_LENGTH && !shared.has(word))
    .flatMap((word) => findWords({ request, words: word }) ?? []);

  return found.length > 0 ? Math.min(...found) : null;
}

/**
 * The subjects of an area the request asks for by their whole names ("direito penal"), or none when
 * it means the whole area: it names every subject, or names the area before any of them ("mais
 * humanas, história também"). Named after them, the area only says where they sit ("mais história,
 * é o que mais cai em humanas"). The model's summary has to name each one too, since a request can
 * name a subject to rule it out ("não quero focar só em história, quero mais humanas").
 */
export function listNamedSubjects({
  area,
  areas,
  request,
  subjects,
  summary,
}: {
  area: string;
  areas: readonly string[];
  request: string;
  subjects: readonly string[];
  summary: string;
}): string[] {
  const mentions = subjects.flatMap((subject) => {
    const at = findWords({ request, words: subject });
    return at === null ? [] : [{ at, subject }];
  });

  const areaAt = findAreaMention({ area, areas, request });
  const firstAt = Math.min(...mentions.map((mention) => mention.at));
  const whole = mentions.length === subjects.length || (areaAt !== null && areaAt < firstAt);

  return whole
    ? []
    : mentions
        .filter(({ subject }) => findWords({ request: summary, words: subject }) !== null)
        .map((mention) => mention.subject);
}
