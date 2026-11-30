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
