import { getMyAreas, getMySchools } from "@zoonk/core/schools/schools/my-schools";
import { AsksCard } from "./asks-card";
import { readAskCount } from "./read-talk";

/** A card for each school where a student waits for this person. Most people never see one. */
export async function AsksForMe() {
  const mine = await getMySchools();

  if (mine?.kind !== "adult") {
    return null;
  }

  const answering = await Promise.all(
    mine.schools.map(async ({ id }) => {
      const { asks } = await getMyAreas({ schoolId: id });
      return asks ? [id] : [];
    }),
  );

  const counts = await Promise.all(
    answering.flat().map(async (schoolId) => ({ first: await readAskCount(schoolId), schoolId })),
  );

  return counts.map(({ first, schoolId }) => (
    <AsksCard first={first} key={schoolId} schoolId={schoolId} />
  ));
}
