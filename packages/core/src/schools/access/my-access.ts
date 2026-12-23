import "server-only";
import { listAreasOff } from "../settings/tools";
import { type SchoolAction, type SchoolArea } from "./areas";
import { type Grant, listGrants } from "./grants";
import { inSchools } from "./in-schools";
import { getSchoolReader } from "./reader";
import { getRoleAccess } from "./roles";
import { type SchoolFacts } from "./school-facts";

/** What one person may do in an area, and whether that's the whole school or only their part of it. */
export type MyAreaAccess = { can: SchoolAction; everywhere: boolean };
export type MyAccess = Partial<Record<SchoolArea, MyAreaAccess>>;

type StaffGrant = Extract<Grant, { audience: "staff" }>;

function listAreas({ grant, schools }: { grant: StaffGrant; schools: readonly SchoolFacts[] }) {
  const roles = schools.find(({ id }) => id === grant.schoolId)?.settings.roles ?? {};

  const changes = Object.fromEntries(
    Object.entries(roles).map(([key, { access }]) => [key, access]),
  );

  return Object.entries(getRoleAccess({ changes, role: grant.role }));
}

function joinAccess(all: readonly MyAreaAccess[]): MyAreaAccess {
  return {
    can: all.some(({ can }) => can === "change") ? "change" : "see",
    everywhere: all.some(({ everywhere }) => everywhere),
  };
}

/**
 * Which pages and buttons a member of the staff has at one school: what they can't open isn't drawn. It
 * decides nothing, since every capability asks again. What the school turned off is nobody's.
 */
export async function getMyAccess({ schoolId }: { schoolId: string }): Promise<MyAccess> {
  "use cache: private";

  const reader = await getSchoolReader();
  const school = reader?.schools.find(({ id }) => id === schoolId);

  if (!reader || !school) {
    return {};
  }

  const { caller, schools } = reader;

  const grants = await inSchools({ read: schools.map(({ id }) => id) }, (db) =>
    listGrants({ caller, db, now: new Date(), schools }),
  );

  const off = listAreasOff(school.settings);

  const given = grants
    .filter((grant) => grant.audience === "staff")
    .filter(({ reach, schoolId: from }) =>
      reach.kind === "school" ? reach.schoolIds.includes(schoolId) : from === schoolId,
    )
    .flatMap((grant) =>
      listAreas({ grant, schools }).map(
        ([area, can]) => [area, { can, everywhere: grant.reach.kind === "school" }] as const,
      ),
    );

  const byArea = Map.groupBy(
    given.filter(([area]) => !off.some((one) => one === area)),
    ([area]) => area,
  );

  return Object.fromEntries(
    [...byArea].map(([area, all]) => [area, joinAccess(all.map(([, access]) => access))]),
  );
}
