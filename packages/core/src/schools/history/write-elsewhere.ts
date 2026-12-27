import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { type SchoolActor, type SchoolFields } from "../access/define-school-capability";
import { type SchoolsDb, setUpNewSchool } from "../access/in-schools";
import { toSchoolTarget } from "../access/targets";
import { writeSchoolHistory } from "./write-history";

/**
 * The other side of a change that's about two places, a town and one of its schools: each keeps it in its own
 * history. Its actor is somebody of the first place, so the second only has their name.
 */
export function writeElsewhere({
  actor: { name, role },
  after,
  also,
  area,
  capability,
  schoolId,
  tx,
}: {
  actor: Pick<SchoolActor, "role"> & { name: string };
  after: SchoolFields;
  /** What else the other side does in the same moment. */
  also?: (client: SchoolsDb) => Promise<void>;
  area: "roles" | "schools";
  capability: string;
  schoolId: string;
  tx: TransactionClient;
}): Promise<void> {
  return setUpNewSchool({ id: schoolId, tx }, async (client) => {
    await writeSchoolHistory({
      db: client,
      entry: {
        action: "change",
        actor: { name, personId: null, role },
        after,
        area,
        // With both sides there, the history says the name of the other place.
        before: {},
        capability,
        target: toSchoolTarget(schoolId),
      },
    });

    await also?.(client);
  });
}
