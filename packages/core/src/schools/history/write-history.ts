import "server-only";
import { tables } from "@zoonk/db";
import { type SchoolAction, type SchoolArea } from "../access/areas";
import { type SchoolFields } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { type FoundTarget } from "../access/targets";

type Entry = {
  action: SchoolAction;
  /** Null when the school's own rules did it. Our team has a name here and is nobody of the school's. */
  actor: { name: string; personId: string | null; role: string } | null;
  after: SchoolFields | null;
  area: SchoolArea;
  before: SchoolFields | null;
  capability: string;
  target: FoundTarget;
};

/** Only the runner and a school's own rules write here, in the transaction of what they record. */
export async function writeSchoolHistory({
  db,
  entry: { action, actor, after, area, before, capability, target },
}: {
  db: SchoolsDb;
  entry: Entry;
}): Promise<void> {
  await db
    .insert(tables.schoolHistories)
    .values({
      action,
      actorId: actor?.personId,
      actorName: actor?.name ?? "",
      actorRole: actor?.role ?? "",
      after,
      area,
      before,
      capability,
      classId: target.classId,
      personId: target.personId,
      targetId: target.id,
    });
}
