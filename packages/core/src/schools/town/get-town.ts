import "server-only";
import { cacheLife } from "next/cache";
import { z } from "zod";
import { getSchoolReader } from "../access/reader";
import { askSchool } from "../access/run-school-capability";
import { type SchoolAnswer } from "../access/school-answer";
import { findTestsNotGiven } from "../rounds/town-tests";
import { type TownChoices, findTownSchools } from "./find-schools";
import { listTownSchools, townSchoolSchema } from "./list-town-schools";
import { type SeenTown, seeTown } from "./see-town";
import { type SeenTownSchool, seeTownSchool } from "./see-town-school";
import { type TownStart, seeTownStart } from "./town-start";

export const townSchoolsSchema = z.object({
  /** When it was read, which says what's late. */
  asOf: z.iso.datetime(),
  schools: z.array(
    townSchoolSchema
      .extend({
        /** The title of a test of the town's that none of its classes began, with half of its days gone. */
        testToGive: z.string().nullable(),
      })
      .meta({ id: "TownSchool" }),
  ),
});

export type TownSchools = z.output<typeof townSchoolsSchema>;
export type TownSchool = TownSchools["schools"][number];

/** A town's schools today, and what each may need its office for. Schools move without it, so it's kept a minute. */
export async function getTownSchools(townId: string): Promise<SchoolAnswer<TownSchools>> {
  "use cache: private";
  cacheLife("minutes");

  const [answer, notGiven] = await Promise.all([
    askSchool(listTownSchools, { schoolId: townId }),
    findTestsNotGiven(townId),
  ]);

  return answer.status === "ready"
    ? {
        data: {
          asOf: answer.data.asOf,
          schools: answer.data.schools.map((school) => ({
            ...school,
            testToGive: (school.start === "ready" && notGiven.get(school.id)) || null,
          })),
        },
        status: "ready",
      }
    : answer;
}

/** The town a school is in, for whoever works there. Null for one that's on its own, or of a town that isn't theirs. */
async function findTownOf(insideId: string): Promise<string | null> {
  "use cache: private";

  const reader = await getSchoolReader();
  const parentId = reader?.schools.find(({ id }) => id === insideId)?.parentId;
  return reader?.schools.find(({ id }) => id === parentId)?.id ?? null;
}

/** One of a town's schools, for its office. */
export async function getTownSchool(
  insideId: string,
): Promise<SchoolAnswer<{ school: SeenTownSchool; townId: string }>> {
  "use cache: private";
  cacheLife("minutes");

  const townId = await findTownOf(insideId);

  if (!townId) {
    return { status: (await getSchoolReader()) ? "notFound" : "signedOut" };
  }

  const answer = await askSchool(seeTownSchool, { insideId, schoolId: townId });

  if (answer.status !== "ready") {
    return answer;
  }

  return answer.data
    ? { data: { school: answer.data, townId }, status: "ready" }
    : { status: "notFound" };
}

/** What a town's office still has to do so each of its schools works. */
export async function getTownStart(townId: string): Promise<SchoolAnswer<TownStart>> {
  "use cache: private";
  cacheLife("minutes");

  return askSchool(seeTownStart, { schoolId: townId });
}

/** The official schools a town may add: its own at first, those of a town it picks, or what it looks for. */
export async function getTownChoices(
  townId: string,
  { inTown = null, typed = "" }: { inTown?: string | null; typed?: string } = {},
): Promise<SchoolAnswer<TownChoices>> {
  "use cache: private";
  cacheLife("minutes");

  return askSchool(findTownSchools, { inTown, schoolId: townId, typed });
}

/** The town a school is in or was asked by, for whoever may answer it. */
export async function getSeenTown(schoolId: string): Promise<SchoolAnswer<SeenTown>> {
  "use cache: private";

  return askSchool(seeTown, { schoolId });
}
