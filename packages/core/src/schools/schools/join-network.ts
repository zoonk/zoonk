import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";

const outputSchema = z.object({ status: z.enum(["asked", "joined"]) });

type Pair = { networkId: string; schoolId: string };

/**
 * The database counts which side said yes from the school this change is for, so neither can answer for the
 * other. Until both did, the network lends nothing and reads nothing.
 */
async function agree(db: SchoolsDb, { networkId, schoolId }: Pair) {
  const [answer] = await db.$queryRaw<{ status: string }[]>`
    SELECT agree_to_join(${schoolId}::uuid, ${networkId}::uuid) AS status`;

  const agreed = outputSchema.safeParse(answer);

  if (!agreed.success) {
    return refuse(answer?.status ?? "notFound");
  }

  return { after: { networkId, schoolId, ...agreed.data }, before: null, output: agreed.data };
}

async function leave(db: SchoolsDb, schoolId: string) {
  const [answer] = await db.$queryRaw<{ left: boolean }[]>`
    SELECT leave_network(${schoolId}::uuid) AS left`;

  if (!answer?.left) {
    return refuse("notFound");
  }

  return { after: { networkId: null, schoolId }, before: null, output: {} };
}

const pairSchema = z.strictObject({ networkId: uuidSchema(), schoolId: uuidSchema() });

/** The school's own yes. The first of the two only asks. */
export const joinNetwork = defineSchoolChange({
  alsoChanges: ["settings"],
  area: "roles",
  input: pairSchema,
  name: "joinNetwork",
  output: outputSchema,
  run: ({ db }, pair) => agree(db, pair),
  target: ({ schoolId }) => ({ school: schoolId }),
});

/** The network's yes. */
export const addSchoolToNetwork = defineSchoolChange({
  alsoChanges: ["settings"],
  area: "roles",
  input: pairSchema,
  name: "addSchoolToNetwork",
  output: outputSchema,
  run: ({ db }, pair) => agree(db, pair),
  target: ({ networkId }) => ({ school: networkId }),
});

export const leaveNetwork = defineSchoolChange({
  alsoChanges: ["settings"],
  area: "roles",
  input: z.strictObject({ schoolId: uuidSchema() }),
  name: "leaveNetwork",
  output: z.object({}),
  run: ({ db }, { schoolId }) => leave(db, schoolId),
  target: ({ schoolId }) => ({ school: schoolId }),
});

export const removeSchoolFromNetwork = defineSchoolChange({
  alsoChanges: ["settings"],
  area: "roles",
  input: pairSchema,
  name: "removeSchoolFromNetwork",
  output: z.object({}),
  run: ({ db }, { schoolId }) => leave(db, schoolId),
  target: ({ networkId }) => ({ school: networkId }),
});
