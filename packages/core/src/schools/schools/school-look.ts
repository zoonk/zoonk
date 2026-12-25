import { eq, foundRow, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, defineSchoolRead, refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { type SchoolFacts } from "../access/school-facts";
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

const LOOK = { columns: { color: true, crestUrl: true, name: true } } as const;

const LOOK_COLUMNS = {
  color: tables.schools.color,
  crestUrl: tables.schools.crestUrl,
  name: tables.schools.name,
};

async function readLook(db: SchoolsDb, { id }: Pick<SchoolFacts, "id">) {
  return foundRow(await db.query.schools.findFirst({ ...LOOK, where: { id } }));
}

async function saveLook({
  db,
  look,
  school,
}: {
  db: SchoolsDb;
  look: Partial<z.output<typeof lookSchema>>;
  school: Pick<SchoolFacts, "id">;
}) {
  const before = await readLook(db, school);

  const after = await db
    .update(tables.schools)
    .set(look)
    .where(eq(tables.schools.id, school.id))
    .returning(LOOK_COLUMNS)
    .then(foundRow);

  return { after, before, output: after };
}

export const seeSchoolLook = defineSchoolRead({
  area: "settings",
  input: z.strictObject({ schoolId: uuidSchema() }),
  name: "seeSchoolLook",
  output: lookSchema,
  run: ({ db, school }) => readLook(db, school),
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
  run: ({ db, school }, { color, name }) => saveLook({ db, look: { color, name }, school }),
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
  output: lookSchema,
  run: ({ db, school }, { crest }) => {
    const crestUrl = crest?.url ?? null;

    if (crest && crest.proof !== signCrest({ crestUrl: crest.url, schoolId: school.id })) {
      return refuse("notOurs");
    }

    return saveLook({ db, look: { crestUrl }, school });
  },
  target: ({ schoolId }) => ({ school: schoolId }),
});
