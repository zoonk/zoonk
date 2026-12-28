import "server-only";
import { createHash } from "node:crypto";
import { type ProfileRole, type TransactionClient } from "@zoonk/db";
import { getCountryChoices, isCountryCode } from "@zoonk/utils/countries";
import { normalizeString } from "@zoonk/utils/string";
import { oweFollowUps, recordFollowUps } from "../../follow-ups/owe-follow-ups";

type Place = Pick<ProfileRole, "kind" | "placeName">;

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
  const owner = await tx.query.users.findFirst({
    columns: { id: true },
    where: { id: userId },
    with: {
      learningProfile: { columns: { homeCountry: true } },
      profile: { columns: { language: true, place: true } },
    },
  });

  const { city, country } = location({
    home: owner?.learningProfile?.homeCountry ?? null,
    language: owner?.profile?.language ?? null,
    place: owner?.profile?.place ?? null,
  });

  const keys = places.map(({ kind, placeName }) =>
    createHash("sha256")
      .update(JSON.stringify([kind, placeKey(placeName), city?.toLowerCase(), country]))
      .digest("hex"),
  );

  const record = source === "cv" ? recordFollowUps : oweFollowUps;

  await record({
    db: tx,
    followUps: [{ input: { city, country, keys: [...new Set(keys)] }, kind: "findRoleBrands" }],
    userId,
  });

  return keys;
}
