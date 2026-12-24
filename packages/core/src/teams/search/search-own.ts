import "server-only";
import { prisma } from "@zoonk/db";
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

/**
 * By what each is called where they see it. Only the few that match are read whole, which is what tells whether
 * somebody can open them.
 */
async function findCourses(
  db: OwnDb,
  { organizationId, search }: { organizationId: string; search: string },
) {
  const [courses, person] = await Promise.all([listMyCourses(db), db.teamsPerson.findFirst()]);

  const titles = await getEditionTitles({
    asked: courses.map(({ training, work }) => ({
      language: work?.language ?? person?.language ?? null,
      trainingId: training.id,
    })),
    organizationId,
  });

  const titled = courses.map((course, index) => ({
    course,
    title: titles[index] ?? course.training.title,
  }));

  const given = titled.filter(({ course }) => course.work !== null);
  const open = titled.filter(({ course }) => course.work === null);

  const found = await outlineCourses(
    { client: prisma, db, organizationId },
    pickFew([...pickTitled(given, search), ...pickTitled(open, search)]).map(
      ({ course }) => course,
    ),
  );

  return found.filter((course) => course !== null);
}

/** What's somebody's own to open, by name: the lists of their Courses, Practice and Certificates pages. */
export const searchOwn = defineOwnRead({
  input: searchInput,
  name: "searchOwn",
  output: z.object({
    certificates: z.array(
      z.object({ code: z.string().nullable(), id: uuidSchema(), title: z.string() }),
    ),
    /** `givenId` is the work, or an open course's own id. */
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
  run: async ({ actor: { organizationId }, db }, { search }) => {
    const [courses, situations, proofs] = await Promise.all([
      findCourses(db, { organizationId, search }),
      readReadySituations(db),
      readOwnProofs(db, organizationId),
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
