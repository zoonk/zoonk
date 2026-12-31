import { asc, tables } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import "server-only";
import { z } from "zod";
import { lessonIconSchema } from "../../library/icons/lesson-icon-contract";
import { defineTeamsRead } from "../access/define-teams-capability";
import { matching } from "../access/matching";
import { byName } from "../people/_utils/by-name";
import { readToday } from "../people/_utils/read-today";
import { PICTURED_TRAINING, readPictures } from "../pictures/read-pictures";
import { countLearners } from "./_utils/count-learners";
import { givenPracticeSchema, readGivenPractices } from "./_utils/given-practices";
import { readStillShared } from "./_utils/still-shared";
import { knowsTopicsSchema, teamStepSchema } from "./_utils/topics-contract";

const MONTH_DAYS = 30;
const MOST_COURSES = 12;

const rowSchema = z.object({
  picture: lessonIconSchema.nullable(),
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
    /** The day they came to Zoonk. There's nothing to count before it. */
    openedOn: z.date(),
    practices: z.array(givenPracticeSchema).describe("The last conversations given to practice"),
    rows: z
      .array(rowSchema)
      .describe("Empty while there's nothing to say yet, which never means that all is well"),
    teams: z.array(z.object({ id: uuidSchema(), name: z.string() })),
    toGo: z.int().describe("People with a course left that a law asks for. No other course counts"),
    today: z.date(),
  }),
  reach: "people",
  run: async ({ db, now }) => {
    const { openedOn, today } = await readToday(db, now);
    const since = new Date(today.getTime() - (MONTH_DAYS - 1) * MS_PER_DAY);

    const [required, [learned = 0], paid, latest, practices] = await Promise.all([
      db.$groups(
        tables.teamsWorks,
        { by: ["personId"] },
        matching.teamsWorks({
          doneOn: { isNull: true },
          person: { leftOn: { isNull: true } },
          training: { cardId: { isNotNull: true } },
        }),
      ),
      countLearners(db, { periodDays: MONTH_DAYS, periods: 1, today }),
      db.$groups(
        tables.teamsWorks,
        { by: ["organizationId"], sum: "plannedMinutes" },
        matching.teamsWorks({ doneOn: { gte: since }, dueOn: { isNotNull: true } }),
      ),
      db.query.teamsTopics.findFirst({ orderBy: { week: "desc" }, where: { kind: "knows" } }),
      readGivenPractices(db),
    ]);

    const topics = latest
      ? await db.query.teamsTopics.findMany({
          where: {
            groupId: { isNotNull: true },
            kind: "knows",
            trainingId: { isNull: true },
            week: { eq: latest.week },
          },
          with: { group: { columns: { id: true, name: true } } },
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

    const courses = await db.query.teamsTrainings.findMany({
      columns: { ...PICTURED_TRAINING, id: true, title: true },
      limit: MOST_COURSES,
      orderBy: (row) => [asc(row.title), asc(row.id)],
      where: { id: { in: [...known] } },
    });

    const pictureOf = await readPictures(courses);

    return {
      learned,
      minutes: paid[0]?.sum ?? 0,
      openedOn,
      practices,
      rows: courses.map(({ id, title, ...course }) => ({
        picture: pictureOf(course),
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
