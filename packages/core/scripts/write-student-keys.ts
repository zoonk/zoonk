import { text } from "node:stream/consumers";
import { closeDatabase } from "@zoonk/db";
import { workInSchool } from "../src/schools/access/work-in-school";
import { deriveCode, derivePictures } from "../src/schools/keys/derive-key";
import { numberStudents } from "../src/schools/keys/key-students";
import { ensureKeys } from "../src/schools/keys/live-keys";

export type StudentPlace = { classId: string; enrollmentId: string; schoolId: string };

/**
 * A class's code and one child's pictures, as their teacher's screen shows them, for the browser suites, which run outside
 * core's server code.
 */
async function write({ classId, enrollmentId, schoolId }: StudentPlace) {
  const now = new Date();

  return workInSchool(schoolId, async ({ db: client, school }) => {
    await numberStudents({ classId, db: client, now, school });
    const [code] = await ensureKeys({ db: client, kind: "classCode", now, owners: [{ classId }] });

    const [pictures] = await ensureKeys({
      db: client,
      kind: "pictures",
      now,
      owners: [{ enrollmentId }],
    });

    return {
      code: deriveCode({ id: code?.id ?? "", kind: "classCode" }),
      pictures: derivePictures(pictures?.id ?? ""),
    };
  });
}

// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The suite's own helper wrote it.
const written = await write(JSON.parse(await text(process.stdin)) as StudentPlace);
process.stdout.write(JSON.stringify(written));
await closeDatabase();
