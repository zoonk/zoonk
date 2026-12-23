import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, defineSchoolRead } from "../access/define-school-capability";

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
