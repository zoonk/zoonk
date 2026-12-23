import "server-only";
import { type School, prisma } from "@zoonk/db";
import { findPlace } from "../places/find-place";
import { type SchoolSettings, readSchoolSettings } from "../schools/school-settings";

declare const opened: unique symbol;

/** What a change needs to know of its school. Only this file makes one, from the school's own row. */
export type OpenSchool = { id: string; keepsRecords: boolean } & { [opened]: true };

export type SchoolFacts = OpenSchool &
  Pick<School, "color" | "crestUrl" | "kind" | "name" | "parentId" | "place" | "timeZone"> & {
    /** Our team knows who answers for its records, or for its network's. */
    isConfirmed: boolean;
    settings: SchoolSettings;
  };

type SchoolRow = School & { parent: Pick<School, "confirmedAt"> | null };

function toFacts(row: SchoolRow): SchoolFacts {
  const isConfirmed = Boolean(row.confirmedAt ?? row.parent?.confirmedAt);

  const facts: Omit<SchoolFacts, typeof opened> = {
    color: row.color,
    crestUrl: row.crestUrl,
    id: row.id,
    isConfirmed,
    // A place whose privacy law nobody read keeps no student records, whoever signed.
    keepsRecords: isConfirmed && findPlace({ code: row.place }).privacy !== undefined,
    kind: row.kind,
    name: row.name,
    parentId: row.parentId,
    place: row.place,
    settings: readSchoolSettings(row.settings),
    timeZone: row.timeZone,
  };

  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The mark that only this file makes one.
  return facts as SchoolFacts;
}

const include = { parent: { select: { confirmedAt: true } } } as const;

/** The named schools, and for a network's people the schools inside it. */
export async function readSchoolsAndTheirs(ids: readonly string[]): Promise<SchoolFacts[]> {
  if (ids.length === 0) {
    return [];
  }

  const rows = await prisma.school.findMany({
    include,
    where: { OR: [{ id: { in: [...ids] } }, { parentId: { in: [...ids] } }] },
  });

  return rows.map((row) => toFacts(row));
}

export async function readSchoolFacts(id: string): Promise<SchoolFacts | null> {
  const row = await prisma.school.findUnique({ include, where: { id } });
  return row && toFacts(row);
}
