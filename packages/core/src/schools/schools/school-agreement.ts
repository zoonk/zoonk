import { type SchoolAgreement } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, defineSchoolRead, refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";

/** Changes with its words, so everyone who signed the old ones is asked again. */
export const AGREEMENT_VERSION = "2026-12-23";

const MAX_TEXT = 80;
const onSchool = z.strictObject({ schoolId: uuidSchema() });
const target = ({ schoolId }: { schoolId: string }) => ({ school: schoolId });

const agreementSchema = z.object({
  acceptedAs: z.string().nullable(),
  acceptedBy: z.string().nullable(),
  /** `checking` is with our team, which writes to the school's contact in the official list. */
  state: z.enum(["checking", "confirmed", "needed", "refused"]),
});

type Agreement = Pick<SchoolAgreement, "acceptedAs" | "acceptedByName" | "checkedAt" | "refusedAt">;

function readLast(db: SchoolsDb): Promise<Agreement | null> {
  return db.schoolAgreement.findFirst({
    orderBy: { acceptedAt: "desc" },
    select: { acceptedAs: true, acceptedByName: true, checkedAt: true, refusedAt: true },
  });
}

type State = z.output<typeof agreementSchema>["state"];

function toState(agreement: Agreement | null, isConfirmed: boolean): State {
  if (isConfirmed) {
    return "confirmed";
  }

  if (!agreement) {
    return "needed";
  }

  return agreement.refusedAt ? "refused" : "checking";
}

export const seeAgreement = defineSchoolRead({
  area: "settings",
  input: onSchool,
  name: "seeAgreement",
  output: agreementSchema,
  run: async ({ db, school }) => {
    const last = await readLast(db);

    return {
      acceptedAs: last?.acceptedAs ?? null,
      acceptedBy: last?.acceptedByName ?? null,
      state: toState(last, school.isConfirmed),
    };
  },
  target,
});

/**
 * Someone says they answer for the school's records and accepts how we keep them. It opens nothing yet: our
 * team checks them first, and an address at the school's domain isn't proof, since students have those too.
 */
export const acceptAgreement = defineSchoolChange({
  area: "settings",
  input: onSchool.extend({
    acceptedAs: z.string().trim().min(1).max(MAX_TEXT),
    name: z.string().trim().min(1).max(MAX_TEXT),
    version: z.literal(AGREEMENT_VERSION),
  }),
  name: "acceptAgreement",
  output: z.object({}),
  run: async ({ actor, db, now, school }, { acceptedAs, name, version }) => {
    if (school.isConfirmed) {
      return refuse("alreadyConfirmed");
    }

    await db.schoolAgreement.createMany({
      data: {
        acceptedAs,
        acceptedAt: now,
        acceptedById: actor.personId,
        acceptedByName: name,
        version,
      },
      skipDuplicates: true,
    });

    return { after: { acceptedAs, name, version }, before: null, output: {} };
  },
  target,
});
