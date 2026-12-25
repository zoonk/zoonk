import { type World, fact, note, step } from "./base.mts";
import { database } from "./sign-in.mts";

/** What only our daily run makes: Zoonk's own company, whose visitors chat in it, and our courses on laws. `make=1` makes them here, as that run does, with no AI. */
export async function rowours(_world: World, { make }: Record<string, string> = {}) {
  const { db, matching, tables } = await database();

  const read = async () => {
    const ours = await db.query.organizations.findFirst({ where: { slug: "teams-zoonk" } });
    const trainings = ours ? await db.query.teamsTrainings.findMany({ columns: { cardId: true, state: true, title: true }, where: { organizationId: ours.id } }) : [];
    const lessons = ours ? await db.query.lessons.findMany({ columns: { contentStatus: true }, where: { organizationId: ours.id } }) : [];
    const written = lessons.filter(({ contentStatus }) => contentStatus === "completed").length;
    const courses = await db.$count(tables.courses, matching.courses({ visibility: "public" }));
    const companies = await db.$count(tables.teamsCompanies);
    return `${ours ? "Zoonk's company is there" : "Zoonk's company isn't there"}, ${trainings.length} courses, ${lessons.length} lessons, ${written} of them written; public courses ${courses}, companies ${companies}`;
  };

  fact("ours", `CHECKED\t${await read()}`);

  if (make) {
    await step("ours", "Made as the daily run makes them", async () => {
      const { keepOurTrainings } = await import("../src/teams/required/keep-our-trainings");
      await keepOurTrainings();
      return read();
    });
  }

  const since = new Date("2026-12-25T15:55:00Z");
  const calls = await db.query.aiCalls.findMany({ columns: { costUsd: true, task: true }, where: { createdAt: { gt: since } } });
  const cost = calls.reduce((sum, { costUsd }) => sum + (costUsd ?? 0), 0);
  note("AI", calls.length);
  fact("ours", `COST\t${calls.length} AI calls since ${since.toISOString()}, $${cost.toFixed(4)}: ${[...new Set(calls.map(({ task }) => task))].join(", ")}`);
}
