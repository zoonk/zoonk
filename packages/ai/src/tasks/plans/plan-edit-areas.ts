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

/**
 * Whether the request names an area by a word no other area's name has, such as "humanas" for
 * Ciências Humanas next to Ciências da Natureza.
 */
export function namesArea({
  area,
  areas,
  request,
}: {
  area: string;
  areas: readonly string[];
  request: string;
}): boolean {
  const said = new Set(toWords(request));

  const shared = new Set(
    areas.filter((other) => other !== area).flatMap((other) => toWords(other)),
  );

  return toWords(area).some(
    (word) => word.length >= MIN_WORD_LENGTH && !shared.has(word) && said.has(word),
  );
}

/** Whether the request says the subject's whole name, such as "direito penal". */
export function namesSubject({ request, subject }: { request: string; subject: string }): boolean {
  return `-${normalizeIdentityText(request)}-`.includes(`-${normalizeIdentityText(subject)}-`);
}
