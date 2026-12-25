import "server-only";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsRead } from "../access/define-teams-capability";
import { byName } from "../people/_utils/by-name";
import { readToday } from "../people/_utils/read-today";
import { countLearners } from "./_utils/count-learners";
import { readStillShared } from "./_utils/still-shared";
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
    learned: z.int().describe("People who started or finished something in the last 30 days"),
    minutes: z
      .int()
      .describe("Planned, of what a law or the company's own date asked, done in the last 30 days"),
    rows: z
      .array(rowSchema)
      .describe("Empty while there's nothing to say yet, which never means that all is well"),
    teams: z.array(z.object({ id: uuidSchema(), name: z.string() })),
    toGo: z.int().describe("People with a course left that a law asks for. No other course counts"),
    today: z.date(),
  }),
  reach: "people",
  run: async ({ db, now }) => {
    const { today } = await readToday(db, now);
    const since = new Date(today.getTime() - (MONTH_DAYS - 1) * MS_PER_DAY);

    const [required, [learned = 0], paid, latest] = await Promise.all([
      db.teamsWork.findMany({
        distinct: ["personId"],
        select: { personId: true },
        where: { doneOn: null, person: { leftOn: null }, training: { cardId: { not: null } } },
      }),
      countLearners(db, { periodDays: MONTH_DAYS, periods: 1, today }),
      db.teamsWork.aggregate({
        _sum: { plannedMinutes: true },
        where: { doneOn: { gte: since }, dueOn: { not: null } },
      }),
      db.teamsTopics.findFirst({ orderBy: { week: "desc" }, where: { kind: "knows" } }),
    ]);

    const topics = latest
      ? await db.teamsTopics.findMany({
          include: { group: { select: { id: true, name: true } } },
          where: { groupId: { not: null }, kind: "knows", trainingId: null, week: latest.week },
        })
      : [];

    const said = topics.flatMap(({ group, topics: steps, ...about }) =>
      group ? [{ about, group, steps: knowsTopicsSchema.safeParse(steps).data ?? [] }] : [],
    );

    const isStillShared = await readStillShared(db, {
      groupIds: said.map(({ group }) => group.id),
      trainingIds: said.flatMap(({ steps }) => steps.map(({ trainingId }) => trainingId)),
    });

    const teams = said
      .map(({ about, group, steps }) => ({
        ...group,
        steps: steps.filter(({ trainingId }) => isStillShared(about, trainingId)),
      }))
      .filter(({ steps }) => steps.length > 0)
      .toSorted(byName);

    const known = [...new Set(teams.flatMap(({ steps }) => steps.map((step) => step.trainingId)))];

    const courses = await db.teamsTraining.findMany({
      orderBy: [{ title: "asc" }, { id: "asc" }],
      select: { id: true, title: true },
      take: MOST_COURSES,
      where: { id: { in: known } },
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
