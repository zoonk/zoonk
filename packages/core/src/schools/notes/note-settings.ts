import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, defineSchoolRead, refuse } from "../access/define-school-capability";
import { getFullName } from "../day/shown-name";
import { listHelpers } from "../safety/helpers";
import { type SchoolSettings } from "../schools/school-settings";
import { changeSettings } from "../settings/change-settings";
import { type NoteKind, isReadyNoteKind, listNoteKinds } from "./note-kinds";

/** What fits a phone's screen with one thumb. */
const MOST = 12;
const MAX_NAME = 40;

const inSchool = z.strictObject({ schoolId: uuidSchema() });

const kindSchema = z.object({
  isSerious: z.boolean(),
  key: z.string(),
  name: z.string().nullable(),
});

const settingsSchema = z.object({
  kinds: z.array(kindSchema),
  /** Who hears first about a serious one. Null before the school named anybody. */
  tells: z.string().nullable(),
});

export type NoteSettings = z.output<typeof settingsSchema>;

/** What a quick note can say here, and who hears about the serious ones. */
export const seeNoteSettings = defineSchoolRead({
  area: "settings",
  input: inSchool,
  name: "seeNoteSettings",
  output: settingsSchema,
  run: async ({ db, now, school }) => {
    const [first] = await listHelpers({ db, now, school });

    const person =
      first && (await db.query.schoolPeople.findFirst({ where: { id: first.personId } }));

    return { kinds: listNoteKinds(school.settings), tells: person ? getFullName(person) : null };
  },
  target: ({ schoolId }) => ({ school: schoolId }),
});

/** A kind the school wrote goes by its own words, so a note keeps saying them after it's taken off the list. */
function toStored({ isSerious, key }: Pick<NoteKind, "isSerious" | "key">) {
  return isReadyNoteKind(key) ? { isSerious, key } : { isSerious, key, name: key };
}

function toHistory(settings: Pick<SchoolSettings, "noteKinds" | "place">) {
  const kinds = listNoteKinds(settings);

  return {
    noteKinds: kinds.map(({ key }) => key),
    seriousNoteKinds: kinds.flatMap(({ isSerious, key }) => (isSerious ? [key] : [])),
  };
}

export const changeNoteKinds = defineSchoolChange({
  alsoChanges: ["classes", "notes"],
  area: "settings",
  input: inSchool.extend({
    kinds: z
      .array(
        z.strictObject({
          isSerious: z.boolean(),
          key: z.string().trim().min(1).max(MAX_NAME).describe("Ours, or the school's own words"),
        }),
      )
      .min(1)
      .max(MOST),
  }),
  name: "changeNoteKinds",
  // It can also stop somebody from hearing that a child was hurt.
  needsSecondStep: () => true,
  output: z.object({}),
  run: async ({ db, school }, { kinds }) => {
    if (new Set(kinds.map(({ key }) => key.toLowerCase())).size !== kinds.length) {
      return refuse("twice");
    }

    const { before } = await changeSettings(db, {
      schoolId: school.id,
      toNext: () => ({ noteKinds: kinds.map((kind) => toStored(kind)) }),
    });

    return {
      after: toHistory({ ...before, noteKinds: kinds }),
      before: toHistory(before),
      output: {},
    };
  },
  target: ({ schoolId }) => ({ school: schoolId }),
});
