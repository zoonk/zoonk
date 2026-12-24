import "server-only";
import { isUuid } from "@zoonk/utils/uuid";
import { cookies } from "next/headers";
import { SCHOOL_AREAS, type SchoolAction, type SchoolArea } from "../access/areas";
import { checkOpen } from "../access/check-open";
import { givesArea } from "../access/covers";
import { listGrants } from "../access/grants";
import { openSchools } from "../access/in-schools";
import { getSchoolReader } from "../access/reader";
import { type SchoolFacts } from "../access/school-facts";

/** Which school's lists someone sees first. Never who may see them, and never what a change is for. */
export const CURRENT_SCHOOL_COOKIE = "zoonk-current-school";

export type MySchool = Pick<
  SchoolFacts,
  "color" | "crestUrl" | "id" | "keepsRecords" | "kind" | "name"
>;

type MySchools = {
  /** Null for someone in no school yet. */
  current: MySchool | null;
  kind: "adult" | "family" | "student";
  schools: MySchool[];
};

function toMySchool({ color, crestUrl, id, keepsRecords, kind, name }: SchoolFacts): MySchool {
  return { color, crestUrl, id, keepsRecords, kind, name };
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

const AREAS = Object.keys(SCHOOL_AREAS).filter((area): area is SchoolArea => area in SCHOOL_AREAS);

export type SchoolAreas = Partial<Record<SchoolArea, SchoolAction>>;

/**
 * What the staff of a school may open there with the plan it has and what it uses, so a menu shows only that.
 * It opens nothing: each page and each change asks for itself.
 */
export async function getMyAreas({ schoolId }: { schoolId: string }): Promise<SchoolAreas> {
  "use cache: private";

  const reader = await getSchoolReader();

  if (!reader || reader.caller.kind !== "adult") {
    return {};
  }

  const { caller, schools } = reader;
  const read = schools.map(({ id }) => id);

  const grants = await openSchools({ read, writes: false }, ({ db }) =>
    listGrants({ caller, db, now: new Date(), schools }),
  );

  const here = grants.filter(
    (grant) =>
      grant.audience === "staff" &&
      (grant.reach.kind === "school"
        ? grant.reach.schoolIds.includes(schoolId)
        : grant.schoolId === schoolId),
  );

  const school = schools.find(({ id }) => id === schoolId);

  const can = (area: SchoolArea, action: SchoolAction) => {
    const asked = { action, area, audiences: ["staff"] } as const;

    return (
      school !== undefined &&
      checkOpen(school, asked) === "open" &&
      here.some((grant) => givesArea({ asked, grant, schools }))
    );
  };

  return Object.fromEntries(
    AREAS.flatMap((area): [SchoolArea, SchoolAction][] => {
      if (can(area, "change")) {
        return [[area, "change"]];
      }

      return can(area, "see") ? [[area, "see"]] : [];
    }),
  );
}
