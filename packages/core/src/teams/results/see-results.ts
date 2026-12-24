import "server-only";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineTeamsRead } from "../access/define-teams-capability";
import { countLearners } from "./_utils/count-learners";
import { knowsTopicsSchema, teamStepSchema } from "./_utils/topics-contract";

const MONTH_DAYS = 30;
const MOST_COURSES = 12;
const MINUTES_PER_HOUR = 60;

const rowSchema = z.object({
  steps: z.array(teamStepSchema.nullable()),
  title: z.string(),
  trainingId: uuidSchema(),
});

/** What each team knows, in three steps. Never a person, and never a team of four. */
export const seeResults = defineTeamsRead({
  input: z.strictObject({}),
  name: "seeResults",
  needs: "runs",
  output: z.object({
    /** Of what a law or the company's own date asked, done in the last 30 days. */
    hours: z.int(),
    learned: z.int(),
    /** Courses down, teams across. Null where there's nothing sure to say of that team. */
    rows: z.array(rowSchema),
    teams: z.array(z.object({ id: uuidSchema(), name: z.string() })),
    /** People who still have something a law asks. */
    toGo: z.int(),
    today: z.date(),
  }),
  reach: "people",
  run: async ({ db, now }) => {
    const { timeZone } = await db.teamsCompany.findFirstOrThrow({ select: { timeZone: true } });
    const today = getDateInTimeZone({ date: now, timeZone });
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

    const teams = topics
      .flatMap(({ group, topics: said }) => {
        const steps = knowsTopicsSchema.safeParse(said).data ?? [];
        return group && steps.length > 0 ? [{ ...group, steps }] : [];
      })
      .toSorted((a, b) => a.name.localeCompare(b.name));

    const known = [...new Set(teams.flatMap(({ steps }) => steps.map((step) => step.trainingId)))];

    const courses = await db.teamsTraining.findMany({
      orderBy: [{ title: "asc" }, { id: "asc" }],
      select: { id: true, title: true },
      take: MOST_COURSES,
      where: { id: { in: known } },
    });

    return {
      // oxlint-disable-next-line no-underscore-dangle -- Prisma's own name for a sum.
      hours: Math.round((paid._sum.plannedMinutes ?? 0) / MINUTES_PER_HOUR),
      learned,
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
