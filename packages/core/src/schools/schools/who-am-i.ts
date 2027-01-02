import "server-only";
import { z } from "zod";
import { schoolAreasSchema } from "../access/areas-schema";
import { getMyAccount } from "../access/my-account";
import { readSchoolReader } from "../access/reader";
import { defineSchoolTask } from "../phone/define-school-task";
import { studentBuddySchema } from "../student/buddy-schema";
import { getMyName } from "./my-name";
import { getMyAreas, getMySchools } from "./my-schools";

const schoolSchema = z.object({
  /** What the staff may open here. Empty for a student and a family. */
  areas: schoolAreasSchema,
  color: z.string().nullable(),
  crestUrl: z.string().nullable(),
  /** The school has our lessons. Without them a student has their test days and their marks. */
  hasLessons: z.boolean(),
  id: z.string(),
  /** Whether they get in here as a child's family. */
  isFamily: z.boolean(),
  /** False for a practice space, which holds first names and no family. */
  keepsRecords: z.boolean(),
  kind: z.enum(["network", "school", "solo"]),
  name: z.string(),
  /** Their own id at this school. */
  personId: z.string(),
  place: z.string(),
  roles: z.array(z.object({ name: z.string().nullable(), role: z.string() })),
  timeZone: z.string(),
});

/** Who this is and the schools they're in. What an app asks first, and again when it comes back. */
export const whoAmI = defineSchoolTask({
  input: z.strictObject({}),
  name: "whoAmI",
  output: z.object({
    /** An adult's Zoonk account, which stays the same whatever school they join or leave. */
    accountId: z.string().nullable(),
    /** A student's, by the grade they're in, which says how a page speaks to them. Null in no class, and for everybody else. */
    age: z.int().nullable(),
    /** A student's own. Null until they pick one, and for everybody else. */
    buddy: studentBuddySchema.nullable(),
    /** An adult's account's, where our team answers them. */
    email: z.string().nullable(),
    kind: z.enum(["adult", "family", "student"]),
    /** An adult's is their account's: their name there, or else their email address. */
    name: z.string().nullable(),
    schools: z.array(schoolSchema),
  }),
  run: async () => {
    const [account, reader, mine, named] = await Promise.all([
      getMyAccount(),
      readSchoolReader(),
      getMySchools(),
      getMyName(),
    ]);

    if (!reader || !mine) {
      return { status: "signedOut" };
    }

    const personIds = new Map(
      reader.caller.places.map(({ personId, schoolId }) => [schoolId, personId]),
    );

    const schools = await Promise.all(
      mine.schools.map(async (school) => ({
        ...school,
        areas: await getMyAreas({ schoolId: school.id }),
        personId: personIds.get(school.id) ?? "",
      })),
    );

    return {
      data: {
        accountId: account?.id ?? null,
        age: named?.age ?? null,
        buddy: named?.buddy ?? null,
        email: account?.email ?? null,
        kind: mine.kind,
        name: named?.name ?? account?.name ?? null,
        schools,
      },
      status: "ready",
    };
  },
});
