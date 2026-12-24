import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, defineSchoolRead, refuse } from "../access/define-school-capability";
import { digestSecret } from "../access/seal";

const MAX_NAME = 120;

const lookSchema = z.object({
  color: z
    .string()
    .regex(/^#[0-9a-f]{6}$/u)
    .nullable(),
  crestUrl: z.url().nullable(),
  name: z.string().trim().min(1).max(MAX_NAME),
});

const LOOK = { color: true, crestUrl: true, name: true } as const;

export const seeSchoolLook = defineSchoolRead({
  area: "settings",
  input: z.strictObject({ schoolId: uuidSchema() }),
  name: "seeSchoolLook",
  notOnPhone: "setup",
  output: lookSchema,
  run: ({ db, school }) => db.school.findUniqueOrThrow({ select: LOOK, where: { id: school.id } }),
  target: ({ schoolId }) => ({ school: schoolId }),
});

export const changeSchoolLook = defineSchoolChange({
  area: "settings",
  input: z.strictObject({
    color: lookSchema.shape.color,
    name: lookSchema.shape.name,
    schoolId: uuidSchema(),
  }),
  name: "changeSchoolLook",
  notOnPhone: "setup",
  output: lookSchema,
  run: async ({ db, school }, { color, name }) => {
    const before = await db.school.findUniqueOrThrow({ select: LOOK, where: { id: school.id } });

    const after = await db.school.update({
      data: { color, name },
      select: LOOK,
      where: { id: school.id },
    });

    return { after, before, output: after };
  },
  target: ({ schoolId }) => ({ school: schoolId }),
});

/** Only `changeCrest` makes one, for the picture it has just stored for this school. */
export function signCrest({ crestUrl, schoolId }: { crestUrl: string; schoolId: string }): string {
  return digestSecret(`crest:${schoolId}:${crestUrl}`);
}

/** The picture itself is stored first, by `changeCrest`. An address anyone else sends is refused. */
export const changeSchoolCrest = defineSchoolChange({
  area: "settings",
  input: z.strictObject({
    crest: z.strictObject({ proof: z.string(), url: z.url() }).nullable(),
    schoolId: uuidSchema(),
  }),
  name: "changeSchoolCrest",
  notOnPhone: "setup",
  output: lookSchema,
  run: async ({ db, school }, { crest }) => {
    const crestUrl = crest?.url ?? null;

    if (crest && crest.proof !== signCrest({ crestUrl: crest.url, schoolId: school.id })) {
      return refuse("notOurs");
    }

    const before = await db.school.findUniqueOrThrow({ select: LOOK, where: { id: school.id } });

    const after = await db.school.update({
      data: { crestUrl },
      select: LOOK,
      where: { id: school.id },
    });

    return { after, before, output: after };
  },
  target: ({ schoolId }) => ({ school: schoolId }),
});
