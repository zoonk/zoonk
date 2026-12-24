import "server-only";
import { isUuid } from "@zoonk/utils/uuid";
import { cookies } from "next/headers";
import { SCHOOL_AREAS, type SchoolAction, type SchoolArea } from "../access/areas";
import { givesArea } from "../access/covers";
import { type Grant, listGrants } from "../access/grants";
import { openSchools } from "../access/in-schools";
import { getSchoolReader } from "../access/reader";
import { type SchoolFacts } from "../access/school-facts";
import { getSchoolRole } from "../roles/role-list";
import { listAreasOff } from "../settings/tools";

/** Which school's lists someone sees first. Never who may see them, and never what a change is for. */
export const CURRENT_SCHOOL_COOKIE = "zoonk-current-school";

export type MySchool = Pick<
  SchoolFacts,
  "color" | "crestUrl" | "id" | "keepsRecords" | "kind" | "name" | "place"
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
}: SchoolFacts): MySchool {
  return { color, crestUrl, id, keepsRecords, kind, name, place };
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

  const roles = new Set(here.flatMap((grant) => (grant.audience === "staff" ? [grant.role] : [])));

  return {
    isFamily: here.some(({ audience }) => audience === "family"),
    roles: [...roles].map((role) => ({ name: getSchoolRole({ role, school }).name, role })),
  };
}

/**
 * The schools this person is in, by name, and the one they had open last. Null when nobody is signed in.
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

/**
 * What the staff of a school may open there, so a menu shows only that. What the school turned off is
 * nobody's. It opens nothing: each page and each change asks for itself.
 */
export async function getMyAreas({ schoolId }: { schoolId: string }): Promise<SchoolAreas> {
  "use cache: private";

  const [reader, grants] = await Promise.all([getSchoolReader(), getMyGrants()]);

  if (!reader || reader.caller.kind !== "adult") {
    return {};
  }

  const { schools } = reader;
  const settings = schools.find(({ id }) => id === schoolId)?.settings;
  const off = new Set<SchoolArea>(settings ? listAreasOff(settings) : []);

  const here = grants.filter(
    (grant) =>
      grant.audience === "staff" &&
      (grant.reach.kind === "school"
        ? grant.reach.schoolIds.includes(schoolId)
        : grant.schoolId === schoolId),
  );

  const can = (area: SchoolArea, action: SchoolAction) =>
    here.some((grant) =>
      givesArea({ asked: { action, area, audiences: ["staff"] }, grant, schools }),
    );

  return Object.fromEntries(
    AREAS.filter((area) => !off.has(area)).flatMap((area): [SchoolArea, SchoolAction][] => {
      if (can(area, "change")) {
        return [[area, "change"]];
      }

      return can(area, "see") ? [[area, "see"]] : [];
    }),
  );
}
