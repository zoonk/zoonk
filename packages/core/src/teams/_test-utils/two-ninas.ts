import { randomUUID } from "node:crypto";
import { db, foundRow, tables } from "@zoonk/db";
import { TEAMS_COMPANY_TABLES } from "@zoonk/db/teams-tables";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { memoryFactFixture } from "@zoonk/testing/fixtures/memory";
import { chargeHold } from "../../brands/billing/charges";
import { settleHold } from "../../brands/billing/holds";
import { claimUsageFor } from "../../entitlements/claim-usage";
import { runOwnCapability } from "../access/run-own-capability";
import { loadToPlay } from "../lessons/_utils/given-content";
import { saveGivenLesson } from "../lessons/saved-lessons";
import { sayItHelped } from "../lessons/say-it-helped";
import { makeCourseTopics, makeTeamTopics } from "../results/make-topics";
import { answerScreen } from "./answer-screen";
import { placeAt, playAs } from "./given-course";
import { type Persona, type TeamsWorld } from "./teams-world";

const DONE = new Date("2026-04-08");
const TRIES = { awful: 3, perfect: 1 } as const;
const MOOD = { awful: -3, perfect: 3 } as const;

export type Nina = "awful" | "perfect";

async function liveHerOwnLife(world: TeamsWorld) {
  const { userId } = world.people.nina;

  await goalFixture({ title: "Leave Finch for a job in Boston", userId });

  await memoryFactFixture({
    category: "context",
    origin: "said",
    statement: "Can't stand her manager",
    userId,
  });

  await db.insert(tables.learnerConditions).values({ condition: "adhd", userId });
}

/**
 * On the company's plan. It costs the same whatever it's about, and that sum is all the company's bill has of
 * it.
 */
async function learnAlone(world: TeamsWorld, nina: Nina): Promise<void> {
  const { userId } = world.people.nina;
  const title = nina === "awful" ? "Get divorced and keep the house" : "Excel formulas";

  await world.db.update(tables.teamsCompanies).set({ ownCourses: "everyone" });
  const { id: goalId } = await goalFixture({ title, userId });
  const targetId = randomUUID();

  const asked = await claimUsageFor({
    kind: "tutorMessage",
    subject: { goalId },
    targetId,
    userId,
  });

  if (asked.status !== "allowed" || !asked.holdId) {
    throw new Error(`Her company didn't pay: ${JSON.stringify(asked)}`);
  }

  const { holdId } = asked;

  await db.transaction((tx) =>
    chargeHold(tx, { holdId, kind: "ai", micros: 900, occurredAt: DONE, sourceKey: targetId }),
  );

  await settleHold(holdId);
}

export async function playLesson(
  world: TeamsWorld,
  {
    index,
    isRight,
    persona,
    round,
  }: { index: number; isRight: boolean; persona: Persona; round: number },
) {
  const { refunds } = world;
  const lesson = refunds.lessons[index];
  const loaded = lesson && (await loadToPlay({ lessonId: lesson.id, version: 1 }));

  const { answer, finish } = playAs(world, persona, {
    givenId: refunds.workOf(persona),
    lessonId: lesson?.id ?? "",
    round,
  });

  await (loaded?.lesson.steps ?? []).reduce<Promise<unknown>>(async (earlier, step) => {
    await earlier;
    const picked = answerScreen(step)[isRight ? "right" : "wrong"];
    return picked && answer({ answer: picked, attemptId: randomUUID(), stepId: step.id });
  }, Promise.resolve());

  return finish(placeAt(loaded?.lesson.steps.at(-1)?.id ?? ""));
}

const TEAMMATES = ["leo", "marcus", "noah", "priya", "writer"] as const;

async function playCourse(world: TeamsWorld, nina: Nina): Promise<void> {
  const isRight = nina === "perfect";

  const teach = (persona: Persona, index: number, right: boolean) =>
    playLesson(world, { index, isRight: right, persona, round: 1 });

  await Promise.all(
    TEAMMATES.map(async (persona) => {
      await teach(persona, 0, false);
      await teach(persona, 1, true);
    }),
  );

  await teach("nina", 0, isRight);
  await teach("nina", 1, isRight);

  await Array.from({ length: TRIES[nina] }).reduce<Promise<unknown>>(async (earlier, _, index) => {
    await earlier;
    const round = index + 1;
    return playLesson(world, { index: 2, isRight: round === TRIES[nina], persona: "nina", round });
  }, Promise.resolve());

  await world.as("nina", () =>
    runOwnCapability({
      capability: sayItHelped,
      company: world.organizationId,
      sent: { givenId: world.refunds.workOf("nina"), helped: isRight },
    }),
  );

  // Which lessons somebody keeps for later says what they find hard.
  if (!isRight) {
    await Promise.all(
      world.refunds.lessons.map(({ id: lessonId }) =>
        world.as("nina", () =>
          runOwnCapability({
            capability: saveGivenLesson,
            company: world.organizationId,
            sent: { givenId: world.refunds.workOf("nina"), lessonId, saved: true },
          }),
        ),
      ),
    );
  }

  const { organizationId, refunds } = world;
  const week = { organizationId, week: new Date("2099-01-05") };

  await Promise.all([
    makeCourseTopics({ ...week, trainingId: refunds.trainingId }),
    makeTeamTopics({ ...week, groupId: world.groupId("Support") }),
  ]);
}

/**
 * Two people finish the same course on the same day. Every lane adds what its own screens keep of somebody,
 * the good and the bad, so what the company gets can be compared.
 */
export async function playNina(world: TeamsWorld, nina: Nina): Promise<void> {
  const isAwful = nina === "awful";
  const { db: client } = world;
  const { userId } = world.people.nina;

  await playCourse(world, nina);
  await learnAlone(world, nina);

  const run = foundRow(
    await client
      .insert(tables.practiceRuns)
      .values({
        channel: "chat",
        endedAt: DONE,
        ending: isAwful ? "theyLeft" : "personLeft",
        mood: MOOD[nina],
        page: { who: "Diane" },
        userId,
      })
      .returning(),
  );

  await client
    .insert(tables.practiceLines)
    .values({
      mood: MOOD[nina],
      position: 0,
      runId: run.id,
      side: "person",
      userId,
      words: isAwful ? "Read the policy, lady" : "When do you need it by?",
    });

  if (isAwful) {
    await liveHerOwnLife(world);
  }
}

function toText(_: string, item: unknown): unknown {
  return typeof item === "bigint" ? String(item) : item;
}

/** Two companies are never the same row for row, so ids, addresses, codes and the instant of a write are told apart. */
export function withoutWhich(world: TeamsWorld, value: unknown): string {
  const names = new Map(Object.entries(world.people).map(([persona, { id }]) => [id, persona]));

  return (
    JSON.stringify(value, toText, 2)
      .replaceAll(world.address, "<address>")
      .replaceAll(/[\da-f]{64}|(?<=\/)[\w-]{43}(?=")/gu, "<code>")
      .replaceAll(/[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}/gu, (id) => names.get(id) ?? "<id>")
      .replaceAll(/(?<="code": ")[\dA-Z]{12}(?=")/gu, "<code>")
      // A digest of a page that's compared word for word anyway, with its ids in it.
      .replaceAll(/(?<="(?:digest|reviewed)": ")[\w-]{43}(?=")/gu, "<digest>")
      .replaceAll(/\d{4}-\d{2}-\d{2}T(?!00:00:00\.000Z)[\d:.]+Z/gu, "<now>")
  );
}

export async function readCompany(world: TeamsWorld): Promise<Record<string, string[]>> {
  const found = await Promise.all(
    TEAMS_COMPANY_TABLES.map(async (name) => {
      const reads: { findMany: () => Promise<object[]> } = world.db.query[name];
      const rows = await reads.findMany();
      return [name, rows.map((row) => withoutWhich(world, row)).toSorted()] as const;
    }),
  );

  return Object.fromEntries(found);
}
