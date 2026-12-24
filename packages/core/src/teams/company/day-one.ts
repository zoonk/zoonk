import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { listCompanyLaws } from "../../requirements/company-laws";
import { isTaughtHere } from "../../requirements/course-hours";
import { defineTeamsRead } from "../access/define-teams-capability";
import { readPlacedCompany, toRequirementFacts } from "../required/law-facts";

const FACES = 5;
const openedSchema = z.object({ need: z.string().nullish() });

/**
 * What whoever runs a company sees until its people get their first thing: what to do now, and what else is there.
 * Null from then on, when the page is the ordinary Today.
 */
export const seeDayOne = defineTeamsRead({
  input: z.strictObject({}),
  name: "seeDayOne",
  needs: "runs",
  output: z
    .object({
      /** The last course they started, which is what comes next. */
      course: z.object({ id: uuidSchema(), isReady: z.boolean(), title: z.string() }).nullable(),
      hasLaws: z.boolean(),
      /** Courses ready to give on what the law asks of them. */
      laws: z.int().nonnegative(),
      /** What their team needs, as they typed it before there was a company. */
      need: z.string().nullable(),
      /** Everybody on the list besides whoever is looking. */
      others: z.object({ names: z.array(z.string()), total: z.int().nonnegative() }),
      /** The last conversation they made or brought, ready to give. */
      situation: z.object({ id: uuidSchema(), title: z.string() }).nullable(),
    })
    .nullable(),
  reach: "people",
  run: async ({ actor, db }) => {
    if ((await db.teamsAssignment.count()) > 0) {
      return null;
    }

    const others = { approvedAt: { not: null }, id: { not: actor.personId }, leftOn: null };

    const [company, opened, courses, lawCourses, situation, names, total] = await Promise.all([
      readPlacedCompany(db),
      db.teamsHistory.findFirst({ where: { what: "openCompany" } }),
      db.teamsTraining.findMany({
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: 1,
        where: { cardId: null, state: { not: "retired" } },
      }),
      db.teamsTraining.count({ where: { cardId: { not: null } } }),
      db.teamsSituation.findFirst({
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        where: { state: "ready" },
      }),
      db.teamsPerson.findMany({
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        select: { name: true },
        take: FACES,
        where: others,
      }),
      db.teamsPerson.count({ where: others }),
    ]);

    const [course] = courses;
    const facts = toRequirementFacts(company);

    return {
      course: course
        ? { id: course.id, isReady: course.state === "ready", title: course.title }
        : null,
      hasLaws: lawCourses > 0,
      laws: listCompanyLaws(facts).filter(({ card }) => isTaughtHere(card, facts)).length,
      need: openedSchema.safeParse(opened?.after).data?.need ?? null,
      others: { names: names.map(({ name }) => name), total },
      situation: situation && { id: situation.id, title: situation.title },
    };
  },
  tool: false,
});
