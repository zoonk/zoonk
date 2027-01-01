import { desc, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { lessonIconSchema } from "../../library/icons/lesson-icon-contract";
import { type PeopleDb } from "../access/company-db";
import { defineTeamsRead } from "../access/define-teams-capability";
import { findLawCourses } from "../library/find-law-courses";
import { readPictures } from "../pictures/read-pictures";
import { practicePersonSchema, readPracticePerson } from "../pictures/read-practice-person";

const openedSchema = z.object({ need: z.string().nullish() });
const pictured = { picture: lessonIconSchema.nullable(), title: z.string() };

const readySchema = z.discriminatedUnion("kind", [
  z.object({ ...pictured, id: uuidSchema(), kind: z.literal("training") }),
  z.object({
    ...pictured,
    id: uuidSchema(),
    kind: z.literal("situation"),
    who: practicePersonSchema.nullable(),
  }),
  /** What they typed is about a law, whose course is on the company's list already or not. */
  z.object({
    ...pictured,
    cardId: z.string(),
    kind: z.literal("law"),
    trainingId: uuidSchema().nullable(),
  }),
]);

async function findReady(
  db: PeopleDb,
  need: string | null,
): Promise<z.output<typeof readySchema> | null> {
  const [course, situation] = await Promise.all([
    db.query.teamsTrainings.findFirst({
      orderBy: (row) => [desc(row.createdAt), desc(row.id)],
      where: { cardId: { isNull: true }, state: { ne: "retired" } },
    }),
    db.query.teamsSituations.findFirst({
      orderBy: (row) => [desc(row.createdAt), desc(row.id)],
      where: { state: "ready" },
    }),
  ]);

  const pictureOf = await readPictures([course, situation]);

  if (course?.state === "ready") {
    const { id, title } = course;
    return { id, kind: "training", picture: pictureOf(course), title };
  }

  if (situation) {
    const { id, title } = situation;
    const who = readPracticePerson(situation);
    return { id, kind: "situation", picture: pictureOf(situation), title, who };
  }

  const [law] =
    need && !course ? await findLawCourses(db, { isSure: true, mayAdd: true, words: need }) : [];

  if (!law) {
    return null;
  }

  const { cardId, picture, title, trainingId } = law;
  return { cardId, kind: "law", picture, title, trainingId };
}

/** What a company opened for and the first thing it made. Null once somebody was given anything. */
export const seeDayOne = defineTeamsRead({
  input: z.strictObject({}),
  name: "seeDayOne",
  needs: "runs",
  output: z.object({ need: z.string().nullable(), ready: readySchema.nullable() }).nullable(),
  reach: "people",
  run: async ({ db }) => {
    if ((await db.$count(tables.teamsAssignments)) > 0) {
      return null;
    }

    const opened = await db.query.teamsHistories.findFirst({ where: { what: "openCompany" } });
    const need = openedSchema.safeParse(opened?.after).data?.need ?? null;
    return { need, ready: await findReady(db, need) };
  },
  tool: false,
});
