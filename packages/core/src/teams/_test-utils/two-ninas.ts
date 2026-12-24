import { randomUUID } from "node:crypto";
import { prisma } from "@zoonk/db";
import { TEAMS_COMPANY_MODELS } from "@zoonk/db/teams-models";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { memoryFactFixture } from "@zoonk/testing/fixtures/memory";
import { toDelegateName } from "../access/door-table";
import { finishWork, startWork } from "../work/finish-work";
import { type TeamsWorld } from "./teams-world";

const DONE = new Date("2026-04-08");
const LESSONS = 3;
const SCREENS = 4;
const SECONDS = { awful: 2400, perfect: 180 } as const;
const TRIES = { awful: 3, perfect: 1 } as const;
const MOOD = { awful: -3, perfect: 3 } as const;

/** The perfect one needs one try and gets everything right. The awful one passes on her third. */
export type Nina = "awful" | "perfect";

/** What she says about herself on her own Zoonk, which no company may ever read. */
async function liveHerOwnLife(world: TeamsWorld) {
  const { userId } = world.people.nina;

  await goalFixture({ title: "Leave Finch for a job in Boston", userId });

  await memoryFactFixture({
    category: "context",
    origin: "said",
    statement: "Can't stand her manager",
    userId,
  });

  await prisma.learnerCondition.create({ data: { condition: "adhd", userId } });
}

/**
 * The same course, finished the same day, by one of two people. Every lane adds what its own screens keep of
 * somebody, the good and the bad, so what the company gets can be compared.
 */
export async function playNina(world: TeamsWorld, nina: Nina): Promise<void> {
  const isAwful = nina === "awful";
  const { db, refunds } = world;
  const { userId } = world.people.nina;
  const workId = refunds.workOf("nina");

  await db.teamsTraining.updateMany({ data: { mark: 80 }, where: { id: refunds.trainingId } });

  await prisma.$transaction((tx) =>
    startWork(tx, {
      language: "en",
      now: DONE,
      organizationId: world.organizationId,
      plannedMinutes: 12,
      workId,
    }),
  );

  const parts = await db.teamsOwnPart.createManyAndReturn({
    data: Array.from({ length: LESSONS }, (_, position) => ({
      doneAt: DONE,
      helped: position === LESSONS - 1 ? !isAwful : null,
      isCheck: position === LESSONS - 1,
      language: "en",
      lessonId: randomUUID(),
      lessonVersion: 1,
      place: {
        atMap: false,
        examples: [],
        guesses: [],
        missing: [],
        samples: [],
        stepId: randomUUID(),
      },
      position,
      seconds: SECONDS[nina],
      textHash: `words-${position}`,
      trainingId: refunds.trainingId,
      tries: TRIES[nina],
      userId,
      workId,
    })),
  });

  await db.teamsOwnAnswer.createMany({
    data: parts.flatMap(({ id: partId }) =>
      Array.from({ length: SCREENS }, () => ({
        answer: { option: isAwful ? 2 : 0 },
        id: randomUUID(),
        partId,
        score: isAwful ? 0 : 1,
        stepId: randomUUID(),
        userId,
      })),
    ),
  });

  const run = await db.practiceRun.create({
    data: {
      channel: "chat",
      endedAt: DONE,
      ending: isAwful ? "theyLeft" : "personLeft",
      mood: MOOD[nina],
      page: { who: "Diane" },
      userId,
    },
  });

  await db.practiceLine.create({
    data: {
      mood: MOOD[nina],
      position: 0,
      runId: run.id,
      side: "person",
      userId,
      words: isAwful ? "Read the policy, lady" : "When do you need it by?",
    },
  });

  if (isAwful) {
    await liveHerOwnLife(world);
  }

  // One passes at the first try and the other at the third, on the same day.
  await Array.from({ length: TRIES[nina] }, (_, index) => index + 1).reduce<Promise<void>>(
    async (earlier, attempt) => {
      await earlier;

      await prisma.$transaction((tx) =>
        finishWork(tx, {
          facts: { check: { passed: attempt === TRIES[nina] } },
          now: DONE,
          organizationId: world.organizationId,
          workId,
        }),
      );
    },
    Promise.resolve(),
  );
}

function toText(_: string, item: unknown): unknown {
  return typeof item === "bigint" ? String(item) : item;
}

/** Two companies are never the same row for row, so ids, addresses, codes and the instant of a write are told apart. */
export function withoutWhich(world: TeamsWorld, value: unknown): string {
  const names = new Map(Object.entries(world.people).map(([persona, { id }]) => [id, persona]));

  return JSON.stringify(value, toText, 2)
    .replaceAll(world.address, "<address>")
    .replaceAll(/[\da-f]{64}|(?<=\/)[\w-]{43}(?=")/gu, "<code>")
    .replaceAll(/[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}/gu, (id) => names.get(id) ?? "<id>")
    .replaceAll(/(?<="code": ")[\dA-Z]{12}(?=")/gu, "<code>")
    .replaceAll(/\d{4}-\d{2}-\d{2}T(?!00:00:00\.000Z)[\d:.]+Z/gu, "<now>");
}

/** Every row the company has, whatever wrote it, told apart by nothing but what it says. */
export async function readCompany(world: TeamsWorld): Promise<Record<string, string[]>> {
  const tables = await Promise.all(
    TEAMS_COMPANY_MODELS.map(async (model) => {
      const { findMany }: { findMany: () => Promise<object[]> } = world.db[toDelegateName(model)];
      const rows = await findMany();
      return [model, rows.map((row) => withoutWhich(world, row)).toSorted()] as const;
    }),
  );

  return Object.fromEntries(tables);
}
