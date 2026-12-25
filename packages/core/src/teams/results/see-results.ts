import { asc, matching, tables } from "@zoonk/db";
import "server-only";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsRead } from "../access/define-teams-capability";
import { byName } from "../people/_utils/by-name";
import { readToday } from "../people/_utils/read-today";
import { countLearners } from "./_utils/count-learners";
import { knowsTopicsSchema, teamStepSchema } from "./_utils/topics-contract";

const MONTH_DAYS = 30;
const MOST_COURSES = 12;

const rowSchema = z.object({
  steps: z.array(teamStepSchema.nullable()),
  title: z.string(),
  trainingId: uuidSchema(),
});

/** In three steps. Never a person, and never a team of four. */
export const seeResults = defineTeamsRead({
  input: z.strictObject({}),
  name: "seeResults",
  needs: "runs",
  output: z.object({
    learned: z.int(),
    /** Planned, of what a law or the company's own date asked, done in the last 30 days. */
    minutes: z.int(),
    rows: z.array(rowSchema),
    teams: z.array(z.object({ id: uuidSchema(), name: z.string() })),
    toGo: z.int(),
    today: z.date(),
  }),
  reach: "people",
  run: async ({ db, now }) => {
    const { today } = await readToday(db, now);
    const since = new Date(today.getTime() - (MONTH_DAYS - 1) * MS_PER_DAY);

    const [required, [learned = 0], paid, latest] = await Promise.all([
      db
        .selectDistinct({ personId: tables.teamsWorks.personId })
        .from(tables.teamsWorks)
        .where(
          matching.teamsWorks({
            doneOn: { isNull: true },
            person: { leftOn: { isNull: true } },
            training: { cardId: { isNotNull: true } },
          }),
        ),
      countLearners(db, { periodDays: MONTH_DAYS, periods: 1, today }),
      db.teamsWork.aggregate({
        _sum: { plannedMinutes: true },
        where: { doneOn: { gte: since }, dueOn: { not: null } },
      }),
      db.query.teamsTopics.findFirst({ orderBy: { week: "desc" }, where: { kind: "knows" } }),
    ]);

    const topics = latest
      ? await db.query.teamsTopics.findMany({
          with: { group: { columns: { id: true, name: true } } },
          where: {
            groupId: { isNotNull: true },
            kind: "knows",
            trainingId: { isNull: true },
            week: { eq: latest.week },
          },
        })
      : [];

    const teams = topics
      .flatMap(({ group, topics: said }) => {
        const steps = knowsTopicsSchema.safeParse(said).data ?? [];
        return group && steps.length > 0 ? [{ ...group, steps }] : [];
      })
      .toSorted(byName);

    const known = [...new Set(teams.flatMap(({ steps }) => steps.map((step) => step.trainingId)))];

    const courses = await db.query.teamsTrainings.findMany({
      columns: { id: true, title: true },
      orderBy: (row) => [asc(row.title), asc(row.id)],
      limit: MOST_COURSES,
      where: { id: { in: [...known] } },
    });

    return {
      learned,
      minutes: paid._sum.plannedMinutes ?? 0,
      rows: courses.map(({ id, title }) => ({
        steps: teams.map(
          ({ steps }) => steps.find(({ trainingId }) => trainingId === id)?.step ?? null,
        ),
        title,
        trainingId: id,
      })),
      teams: teams.map(({ id, name }) => ({ id, name })),
      toGo: required.length,
      today,
    };
  },
  tool: true,
});
