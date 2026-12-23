import "server-only";
import { isUuid } from "@zoonk/utils/uuid";
import { cookies } from "next/headers";
import { getSchoolReader } from "../access/reader";
import { type SchoolFacts } from "../access/school-facts";

/** Which school's lists someone sees first. Never who may see them, and never what a change is for. */
export const CURRENT_SCHOOL_COOKIE = "zoonk-current-school";

export type MySchool = Pick<SchoolFacts, "color" | "crestUrl" | "id" | "kind" | "name">;

type MySchools = {
  /** Null for someone in no school yet. */
  current: MySchool | null;
  kind: "adult" | "family" | "student";
  schools: MySchool[];
};

function toMySchool({ color, crestUrl, id, kind, name }: SchoolFacts): MySchool {
  return { color, crestUrl, id, kind, name };
}

/**
 * The schools this person is in, by name, and the one they had open last. Null when nobody is signed in.
 * A town's own schools aren't its people's until they open one.
 */
export async function getMySchools(): Promise<MySchools | null> {
  "use cache: private";

  const [reader, jar] = await Promise.all([getSchoolReader(), cookies()]);

  if (!reader) {
    return null;
  }

  const { caller, schools } = reader;
  const own = new Set(caller.places.map(({ schoolId }) => schoolId));

  const mine = schools
    .filter(({ id }) => own.has(id))
    .map((school) => toMySchool(school))
    .toSorted((a, b) => a.name.localeCompare(b.name));

  const last = jar.get(CURRENT_SCHOOL_COOKIE)?.value;
  const current = isUuid(last) ? schools.find(({ id }) => id === last) : undefined;

  return {
    current: current ? toMySchool(current) : (mine[0] ?? null),
    kind: caller.kind,
    schools: mine,
  };
}
