import "server-only";
import { isUuid } from "@zoonk/utils/uuid";
import { cookies } from "next/headers";
import { SCHOOL_AREAS, type SchoolAction, type SchoolArea } from "../access/areas";
import { checkOpen } from "../access/check-open";
import { givesArea, reaches } from "../access/covers";
import { type Grant, HELPER_ROLE, listGrants } from "../access/grants";
import { openSchools } from "../access/in-schools";
import { getSchoolReader } from "../access/reader";
import { type SchoolFacts } from "../access/school-facts";
import { toClassTarget } from "../access/targets";
import { getSchoolRole } from "../roles/role-list";

/** Which school's lists someone sees first. Never who may see them, and never what a change is for. */
export const CURRENT_SCHOOL_COOKIE = "zoonk-current-school";

export type MySchool = Pick<
  SchoolFacts,
  "color" | "crestUrl" | "id" | "keepsRecords" | "kind" | "name" | "place" | "timeZone"
>;

/** What someone is at a school, for the menu that goes from one to another. */
type MyPlace = { isFamily: boolean; roles: { name: string | null; role: string }[] };

type MySchools = {
  /** Null for someone in no school yet. */
  current: MySchool | null;
  kind: "adult" | "family" | "student";
  /** The school they had open last, where nothing is theirs anymore. */
  left: { name: string } | null;
  schools: (MyPlace & MySchool)[];
};

function toMySchool({
  color,
  crestUrl,
  id,
  keepsRecords,
  kind,
  name,
  place,
  timeZone,
}: SchoolFacts): MySchool {
  return { color, crestUrl, id, keepsRecords, kind, name, place, timeZone };
}

/** Every reason this person is anywhere now, read once for all the menus of a page. */
async function getMyGrants(): Promise<Grant[]> {
  "use cache: private";

  const reader = await getSchoolReader();

  if (!reader) {
    return [];
  }

  const { caller, schools } = reader;
  const read = schools.map(({ id }) => id);

  return openSchools({ read, writes: false }, ({ db }) =>
    listGrants({ caller, db, now: new Date(), schools }),
  );
}

function toMyPlace(school: SchoolFacts, grants: readonly Grant[]): MyPlace {
  const here = grants.filter(({ schoolId }) => schoolId === school.id);

  // Being who students ask for comes with a job here and isn't one, so it has no name to show.
  const roles = new Set(
    here.flatMap((grant) =>
      grant.audience === "staff" && grant.role !== HELPER_ROLE ? [grant.role] : [],
    ),
  );

  return {
    isFamily: here.some(({ audience }) => audience === "family"),
    roles: [...roles].map((role) => ({ name: getSchoolRole({ role, school }).name, role })),
  };
}

/**
 * The schools this person is in, by name, and the one they had open last. Null when nobody is signed in, and
 * for a student whose class isn't theirs anymore: what let them in opens nothing, so they start again.
 * A town's own schools aren't its people's until they open one. A school where their last role ended isn't
 * theirs anymore, and `left` says so once.
 */
export async function getMySchools(): Promise<MySchools | null> {
  "use cache: private";

  const [reader, grants, jar] = await Promise.all([getSchoolReader(), getMyGrants(), cookies()]);

  if (!reader) {
    return null;
  }

  const { caller, schools } = reader;
  const own = new Set(caller.places.map(({ schoolId }) => schoolId));

  const reached = new Set(
    grants.flatMap((grant) => {
      if (grant.audience === "staff" && grant.reach.kind === "school") {
        return grant.reach.schoolIds;
      }

      // Someone who only gets messages, such as a link's holder, still has a school to show.
      return grant.audience === "recipient" && caller.kind === "adult" ? [] : [grant.schoolId];
    }),
  );

  const mine = schools
    .filter(({ id }) => own.has(id) && reached.has(id))
    .map((school) => ({ ...toMySchool(school), ...toMyPlace(school, grants) }))
    .toSorted((a, b) => a.name.localeCompare(b.name));

  if (caller.kind === "student" && mine.length === 0) {
    return null;
  }

  const last = jar.get(CURRENT_SCHOOL_COOKIE)?.value;
  const opened = isUuid(last) ? schools.find(({ id }) => id === last) : undefined;
  const isOpen = opened !== undefined && reached.has(opened.id);
  const [onlyLeft] = mine.length === 0 ? schools.filter(({ id }) => own.has(id)) : [];
  const left = isOpen ? undefined : (opened ?? onlyLeft);

  return {
    current: isOpen ? toMySchool(opened) : (mine[0] ?? null),
    kind: caller.kind,
    left: left ? { name: left.name } : null,
    schools: mine,
  };
}

const AREAS = Object.keys(SCHOOL_AREAS).filter((area): area is SchoolArea => area in SCHOOL_AREAS);

export type SchoolAreas = Partial<Record<SchoolArea, SchoolAction>>;

/** What these grants open at a school with the plan it has and what it uses. */
function listOpenAreas({
  grants,
  school,
  schools,
}: {
  grants: readonly Grant[];
  school: SchoolFacts | undefined;
  schools: readonly SchoolFacts[];
}): SchoolAreas {
  const can = (area: SchoolArea, action: SchoolAction) => {
    const asked = { action, area, audiences: ["staff"] } as const;

    return (
      school !== undefined &&
      checkOpen(school, asked) === "open" &&
      grants.some((grant) => givesArea({ asked, grant, schools }))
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

/**
 * What the staff of a school may open there with the plan it has and what it uses, so a menu shows only that.
 * It opens nothing: each page and each change asks for itself.
 */
export async function getMyAreas({ schoolId }: { schoolId: string }): Promise<SchoolAreas> {
  "use cache: private";

  const [reader, grants] = await Promise.all([getSchoolReader(), getMyGrants()]);

  if (!reader || reader.caller.kind !== "adult") {
    return {};
  }

  const { schools } = reader;

  const here = grants.filter(
    (grant) =>
      grant.audience === "staff" &&
      (grant.reach.kind === "school"
        ? grant.reach.schoolIds.includes(schoolId)
        : grant.schoolId === schoolId),
  );

  return listOpenAreas({
    grants: here,
    school: schools.find(({ id }) => id === schoolId),
    schools,
  });
}

export type ClassAreas = {
  areas: SchoolAreas;
  /** The only subjects someone teaches there. Null for whoever has the whole class. */
  subjectIds: string[] | null;
};

/**
 * The same for each class, since a substitute in one may grade in another. The search box offers only what
 * its page would open.
 */
export async function getMyClassAreas({
  classIds,
  schoolId,
}: {
  classIds: readonly string[];
  schoolId: string;
}): Promise<Record<string, ClassAreas>> {
  "use cache: private";

  const [reader, grants] = await Promise.all([getSchoolReader(), getMyGrants()]);

  if (!reader || reader.caller.kind !== "adult") {
    return {};
  }

  const { schools } = reader;
  const school = schools.find(({ id }) => id === schoolId);

  return Object.fromEntries(
    classIds.map((classId): [string, ClassAreas] => {
      const target = toClassTarget({ classId, schoolId });

      const here = grants.filter(
        (grant) => grant.audience === "staff" && reaches({ grant, openClassIds: [], target }),
      );

      const subjectIds = here.flatMap((grant) =>
        grant.audience === "staff" && grant.reach.kind === "classSubject"
          ? [grant.reach.classSubjectId]
          : [],
      );

      const hasAll = subjectIds.length < here.length;

      return [
        classId,
        {
          areas: listOpenAreas({ grants: here, school, schools }),
          subjectIds: hasAll ? null : subjectIds,
        },
      ];
    }),
  );
}
