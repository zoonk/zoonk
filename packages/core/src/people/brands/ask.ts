import "server-only";
import { createHash } from "node:crypto";
import { type ProfileRole, type TransactionClient } from "@zoonk/db";
import { getCountryChoices, isCountryCode } from "@zoonk/utils/countries";
import { normalizeString } from "@zoonk/utils/string";
import { oweFollowUps, recordFollowUps } from "../../follow-ups/owe-follow-ups";

type Place = Pick<ProfileRole, "isCurrent" | "kind" | "placeName">;

function location({
  home,
  language,
  place,
}: {
  home: string | null;
  language: string | null;
  place: string | null;
}) {
  const [town, region, extra] = place?.split(",").map((part) => part.trim()) ?? [];

  const country =
    region && !extra
      ? getCountryChoices({ userLanguage: language ?? "en" }).find(
          ({ code, name }) =>
            code === region.toUpperCase() || normalizeString(name) === normalizeString(region),
        )?.code
      : null;

  const city = country && town && /^[\p{L}\p{M} .'’-]+$/u.test(town) ? town : null;
  return { city, country: country ?? (home && isCountryCode(home) ? home : null) };
}

export function placeKey(name: string) {
  return name.normalize("NFKC").trim().replaceAll(/\s+/gu, " ").toLowerCase();
}

/** Only a digest goes on the shared row. Read the name from a job still waiting when the run starts. */
export async function askForBrands(
  tx: TransactionClient,
  { places, source, userId }: { places: Place[]; source: "cv" | "edit"; userId: string },
) {
  const needsLocation = (place: Place) => place.isCurrent && place.kind === "work";

  const owner = places.some((place) => needsLocation(place))
    ? await tx.query.users.findFirst({
        columns: { id: true },
        where: { id: userId },
        with: {
          learningProfile: { columns: { homeCountry: true } },
          profile: { columns: { language: true, place: true } },
        },
      })
    : null;

  const current = location({
    home: owner?.learningProfile?.homeCountry ?? null,
    language: owner?.profile?.language ?? null,
    place: owner?.profile?.place ?? null,
  });

  const unknown = { city: null, country: null };

  const searches = places.map((place) => {
    const hints = needsLocation(place) ? current : unknown;

    const key = createHash("sha256")
      .update(
        JSON.stringify([
          place.kind,
          placeKey(place.placeName),
          hints.city?.toLowerCase(),
          hints.country,
        ]),
      )
      .digest("hex");

    return { hints, key };
  });

  const groups = Map.groupBy(searches, ({ hints }) => hints);
  const record = source === "cv" ? recordFollowUps : oweFollowUps;

  await record({
    db: tx,
    followUps: [...groups].map(([hints, group]) => ({
      input: { ...hints, keys: [...new Set(group.map(({ key }) => key))] },
      kind: "findRoleBrands",
    })),
    userId,
  });

  return searches.map(({ key }) => key);
}
