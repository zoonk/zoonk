import { type Filter, asc, desc, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { listCompanyLaws } from "../../requirements/company-laws";
import { defineTeamsRead } from "../access/define-teams-capability";
import { matching } from "../access/matching";
import { findLawCourses } from "../library/find-law-courses";
import { getWayHere } from "../required/_utils/way-taught";
import { readPlacedCompany, toRequirementFacts } from "../required/law-facts";
import { findOurTrainings } from "../required/our-trainings";

const FACES = 5;
const openedSchema = z.object({ need: z.string().nullish() });

export const seeDayOne = defineTeamsRead({
  input: z.strictObject({}),
  name: "seeDayOne",
  needs: "runs",
  output: z
    .object({
      course: z.object({ id: uuidSchema(), isReady: z.boolean(), title: z.string() }).nullable(),
      hasLaws: z.boolean(),
      /** The course on a law that what they typed is about, on the company's list already or not. */
      law: z
        .object({ cardId: z.string(), title: z.string(), trainingId: uuidSchema().nullable() })
        .nullable(),
      laws: z.int().nonnegative(),
      need: z.string().nullable(),
      others: z.object({ names: z.array(z.string()), total: z.int().nonnegative() }),
      situation: z.object({ id: uuidSchema(), title: z.string() }).nullable(),
    })
    .nullable(),
  reach: "people",
  run: async ({ actor, db }) => {
    if ((await db.$count(tables.teamsAssignments)) > 0) {
      return null;
    }

    const others = {
      approvedAt: { isNotNull: true },
      id: { ne: actor.personId },
      leftOn: { isNull: true },
    } satisfies Filter<"teamsPeople">;

    const [company, opened, courses, lawCourses, situation, names, total, ours] = await Promise.all(
      [
        readPlacedCompany(db),
        db.query.teamsHistories.findFirst({ where: { what: "openCompany" } }),
        db.query.teamsTrainings.findMany({
          limit: 1,
          orderBy: (row) => [desc(row.createdAt), desc(row.id)],
          where: { cardId: { isNull: true }, state: { ne: "retired" } },
        }),
        db.$count(tables.teamsTrainings, matching.teamsTrainings({ cardId: { isNotNull: true } })),
        db.query.teamsSituations.findFirst({
          orderBy: (row) => [desc(row.createdAt), desc(row.id)],
          where: { state: "ready" },
        }),
        db.query.teamsPeople.findMany({
          columns: { name: true },
          limit: FACES,
          orderBy: (row) => [asc(row.createdAt), asc(row.id)],
          where: others,
        }),
        db.$count(tables.teamsPeople, matching.teamsPeople(others)),
        findOurTrainings(),
      ],
    );

    const [course] = courses;
    const need = openedSchema.safeParse(opened?.after).data?.need ?? null;

    const [law] = need ? await findLawCourses(db, { isSure: true, mayAdd: true, words: need }) : [];
    const facts = toRequirementFacts(company);

    return {
      course: course
        ? { id: course.id, isReady: course.state === "ready", title: course.title }
        : null,
      hasLaws: lawCourses > 0,
      law: law ?? null,
      laws: listCompanyLaws(facts).filter(
        // The same ones Required has as ready to give.
        ({ card, isUnsure }) => !isUnsure && getWayHere(card, { facts, ours }) === "here",
      ).length,
      need,
      others: { names: names.map(({ name }) => name), total },
      situation: situation ? { id: situation.id, title: situation.title } : null,
    };
  },
  tool: false,
});
