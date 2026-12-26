import "server-only";
import { db } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { readReadySituations } from "../../practice/list-practices";
import { defineOwnRead } from "../access/define-teams-capability";
import { type OwnDb } from "../access/own-db";
import { getGivenId, outlineCourses } from "../lessons/given";
import { readOwnProofs } from "../proof/sent-certificates";
import { listMyCourses } from "../today/see-my-courses";
import { getEditionTitles } from "../trainings/get-edition";
import { pickFew, pickTitled, searchInput } from "./search-contract";

/** Only the few that match are read whole, which is what tells whether somebody can open them. */
async function findCourses(
  database: OwnDb,
  { organizationId, search }: { organizationId: string; search: string },
) {
  const [courses, person] = await Promise.all([
    listMyCourses(database),
    database.query.teamsPeople.findFirst(),
  ]);

  const titles = await getEditionTitles({
    asked: courses.map(({ training, work }) => ({
      language: work?.language ?? person?.language ?? null,
      trainingId: training.id,
    })),
    organizationId,
  });

  const titled = courses.map((course, index) => ({
    cardId: course.training.cardId,
    course,
    title: titles[index] ?? course.training.title,
  }));

  const given = titled.filter(({ course }) => course.work !== null);
  const open = titled.filter(({ course }) => course.work === null);

  const found = await outlineCourses(
    { client: db, db: database, organizationId },
    pickFew([...pickTitled(given, search), ...pickTitled(open, search)]).map(
      ({ course }) => course,
    ),
  );

  return found.filter((course) => course !== null);
}

export const searchOwn = defineOwnRead({
  input: searchInput,
  name: "searchOwn",
  output: z.object({
    certificates: z.array(
      z.object({ code: z.string().nullable(), id: uuidSchema(), title: z.string() }),
    ),
    courses: z.array(
      z.object({
        givenId: uuidSchema(),
        isGiven: z.boolean(),
        isRequired: z.boolean(),
        title: z.string(),
      }),
    ),
    practices: z.array(
      z.object({ situationId: uuidSchema(), title: z.string(), workId: uuidSchema().nullable() }),
    ),
  }),
  run: async ({ actor: { organizationId }, db: database }, { search }) => {
    const [courses, situations, proofs] = await Promise.all([
      findCourses(database, { organizationId, search }),
      readReadySituations(database),
      readOwnProofs(database, organizationId),
    ]);

    return {
      certificates: pickTitled(proofs, search),
      courses: courses.map((course) => ({
        givenId: getGivenId(course),
        isGiven: course.work !== null,
        isRequired: course.training.cardId !== null,
        title: course.title,
      })),
      practices: [
        ...pickTitled(
          situations.given.map(({ situation, work }) => ({
            situationId: situation.id,
            title: situation.title,
            workId: work.id,
          })),
          search,
        ),
        ...pickTitled(situations.others, search).map(({ id, title }) => ({
          situationId: id,
          title,
          workId: null,
        })),
      ],
    };
  },
});
