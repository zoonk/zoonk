import { AsyncLocalStorage } from "node:async_hooks";
import { randomUUID } from "node:crypto";
import { markPracticeLine } from "@zoonk/ai/tasks/practice/mark-practice-line";
import { NO_MARKS } from "@zoonk/ai/tasks/practice/practice-marks";
import { type SortedNeed, sortTeamNeed } from "@zoonk/ai/tasks/teams/sort-team-need";
import { db, eq, foundRow, matching, sql, tables } from "@zoonk/db";
import { toUTCMidnight } from "@zoonk/utils/date";
import { cookies } from "next/headers";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { holdLock, waitForBlockedStatement } from "../../_test-utils/learner-lock";
import { hearLine } from "../../practice/hear-line";
import { listMyPractices } from "../../practice/list-practices";
import { READY_SITUATIONS } from "../../practice/ready/ready-situations";
import { writeOurTrainings } from "../_test-utils/our-trainings";
import { startPaying } from "../_test-utils/paying-team";
import { signedInAs } from "../_test-utils/sign-in";
import { makeCourse, readHolds } from "../_test-utils/teams-courses";
import { makeTeamsWorld } from "../_test-utils/teams-world";
import { runOwnCapability } from "../access/run-own-capability";
import { findOurCompany } from "../our-company";
import { bringVisit } from "./bring-visit";
import { decideNeed } from "./decide-need";
import { goBackAsVisitor, seeVisitorPractice, startVisitorPractice } from "./practice-with-visitor";
import { seeTried } from "./see-tried";
import { openTriedLesson } from "./try-lesson";
import { VISITOR_PLACE } from "./visitor";

vi.mock("@zoonk/ai/tasks/teams/sort-team-need", () => ({ sortTeamNeed: vi.fn() }));
vi.mock("@zoonk/ai/tasks/practice/mark-practice-line", () => ({ markPracticeLine: vi.fn() }));

const DAY_MICROS = 10_000_000;
const CHAT_MICROS = 50_000;
const NEW_YORK = { country: "US", region: "NY" };

const token = new AsyncLocalStorage<string>();

async function makeVisitors(count: number) {
  const users = await db
    .insert(tables.users)
    .values(
      Array.from({ length: count }, () => {
        const id = randomUUID();
        return { email: `${id}@guest.test`, id, isAnonymous: true, name: "" };
      }),
    )
    .returning();

  return db
    .insert(tables.sessions)
    .values(
      users.map(({ id: userId }) => ({
        expiresAt: new Date("2099-01-01"),
        token: randomUUID(),
        userId,
      })),
    )
    .returning();
}

async function makeVisitor() {
  const [session] = await makeVisitors(1);

  if (!session) {
    throw new Error("No visitor was made");
  }

  return { as: <T>(run: () => Promise<T>) => token.run(session.token, run), id: session.userId };
}

async function ours(): Promise<string> {
  const id = await findOurCompany();

  if (!id) {
    throw new Error("Our own company isn't there");
  }

  return id;
}

async function leave(micros: number): Promise<void> {
  const organizationId = await ours();
  const day = toUTCMidnight(new Date());
  const spentMicros = DAY_MICROS - micros;

  await db
    .insert(tables.brandGuestSpendDays)
    .values({ day, organizationId, spentMicros })
    .onConflictDoUpdate({
      set: { spentMicros },
      target: [tables.brandGuestSpendDays.organizationId, tables.brandGuestSpendDays.day],
    });
}

async function readSpent(): Promise<number> {
  const { spentMicros } = foundRow(
    await db.query.brandGuestSpendDays.findFirst({
      where: { day: { eq: toUTCMidnight(new Date()) }, organizationId: await ours() },
    }),
  );

  return spentMicros;
}

const ask = (need: string) => decideNeed({ locale: "en", need, place: NEW_YORK });

async function start(readyId: string) {
  const started = await startVisitorPractice({ locale: "en", readyId });
  return started.status === "started" ? started.runId : null;
}

const answerDiane = () => start("sofa-arrived-torn");

const talk = async () => {
  const run = await answerDiane();
  const said = { company: VISITOR_PLACE, requestId: randomUUID(), text: "When?" };
  await hearLine({ ...said, runId: run ?? "" });
  return run;
};

function mockSorted(sorted: Partial<SortedNeed>) {
  const data = {
    chapters: [],
    conversation: null,
    language: null,
    law: null,
    lessons: [],
    title: "Use Excel better",
    way: "own" as const,
    ...sorted,
  };

  vi.mocked(sortTeamNeed).mockResolvedValue({ data } as Awaited<ReturnType<typeof sortTeamNeed>>);
}

describe("trying it before an account", () => {
  beforeAll(async () => {
    await writeOurTrainings("us-harassment-new-york");
  });

  beforeEach(async () => {
    vi.clearAllMocks();

    vi.mocked(cookies).mockImplementation(
      async () =>
        ({ get: () => ({ value: token.getStore() }) }) as unknown as Awaited<
          ReturnType<typeof cookies>
        >,
    );

    vi.mocked(markPracticeLine).mockResolvedValue({
      data: { danger: null, marks: { ...NO_MARKS, asked: true } },
    } as Awaited<ReturnType<typeof markPracticeLine>>);

    await leave(DAY_MICROS);
  });

  it("opens what the words already say with no model, and asks one only for the rest", async () => {
    mockSorted({ lessons: ["Sum a column"] });

    await expect(ask("stop harassment")).resolves.toMatchObject({ kind: "law" });
    await expect(ask("  calm   angry customers ")).resolves.toMatchObject({ kind: "practice" });
    await expect(ask("   ")).resolves.toBeNull();
    await expect(ask("https://finch.example/training")).resolves.toBeNull();
    await expect(ask("olga@finch.example")).resolves.toBeNull();

    expect(sortTeamNeed).not.toHaveBeenCalled();

    await expect(readSpent()).resolves.toBe(0);

    await expect(ask("use Excel better")).resolves.toStrictEqual({
      kind: "plan",
      lessons: ["Sum a column"],
      title: "Use Excel better",
    });

    await expect(readSpent()).resolves.toBeGreaterThan(0);
  });

  it("still opens a course once the day is used up, and when the model fails", async () => {
    const plan = { kind: "plan", lessons: [], title: "Fold napkins well" };

    await leave(0);

    await expect(ask("fold napkins well")).resolves.toStrictEqual(plan);

    expect(sortTeamNeed).not.toHaveBeenCalled();

    await leave(DAY_MICROS);
    vi.mocked(sortTeamNeed).mockRejectedValue(new Error("The model didn't answer"));

    await expect(ask("fold napkins well")).resolves.toStrictEqual(plan);
  });

  it("holds the day's budget with two hundred visitors at once, and fails nobody", async () => {
    const visitors = await makeVisitors(200);
    await leave(CHAT_MICROS * 20);

    const started = await Promise.all(
      visitors.map((visitor) => token.run(visitor.token, answerDiane)),
    );

    const runs = started.filter((run) => run !== null);

    expect(started).toHaveLength(200);
    expect(runs.length).toBeGreaterThan(0);
    expect(runs.length).toBeLessThanOrEqual(20);
    await expect(readSpent()).resolves.toBe(DAY_MICROS - CHAT_MICROS * (20 - runs.length));
  });

  it("gives one visitor five chats a day, the ones back into a moment included", async () => {
    const visitor = await makeVisitor();

    const opened = await visitor.as(async () => {
      const first = await talk();
      const back = await goBackAsVisitor({ position: 1, runId: first ?? "" });
      return [first, back.status, await talk(), await talk(), await talk()];
    });

    expect(opened).toStrictEqual([
      expect.any(String),
      "started",
      ...Array.from({ length: 3 }, () => expect.any(String) as string),
    ]);

    await expect(
      visitor.as(() => startVisitorPractice({ locale: "en", readyId: "sofa-arrived-torn" })),
    ).resolves.toStrictEqual({ status: "usedUp" });
  });

  it("gives one visitor no sixth chat when several start at once", async () => {
    const [visitor, organizationId] = await Promise.all([makeVisitor(), ours()]);

    // Nobody can pay before it's released, so each has counted the others by then or waits its turn.
    const money = holdLock({
      lock: (tx) =>
        tx.execute(
          sql`SELECT 1 FROM brand_guest_spend_days WHERE organization_id = ${organizationId}::uuid FOR UPDATE`,
        ),
    });

    const pid = await money.pid;

    // Each a different one, since the same one again opens the chat that's already there.
    const starting = visitor.as(() =>
      Promise.all(READY_SITUATIONS.slice(0, 7).map(({ id }) => start(id))),
    );

    try {
      await waitForBlockedStatement(pid, /brand_guest_spend_days|FROM users/u, 7);
    } finally {
      money.release();
      await money.done;
    }

    const started = await starting;

    expect(started.filter((run) => run !== null)).toHaveLength(5);
    await expect(readSpent()).resolves.toBe(CHAT_MICROS * 5);
  });

  it("shows a visitor their own chat, never its secret, and nobody else's", async () => {
    const [visitor, other] = await Promise.all([makeVisitor(), makeVisitor()]);
    const run = await visitor.as(answerDiane);
    const runId = run ?? "";
    const see = () => seeVisitorPractice({ country: "US", runId });
    const seen = await visitor.as(see);

    expect(seen).toMatchObject({ end: null, title: "The sofa arrived torn" });
    expect(JSON.stringify(seen)).not.toContain("eighty");
    await expect(other.as(see)).resolves.toBeNull();
  });

  it("opens our own courses and nothing of a company's", async () => {
    const [world, seen] = await Promise.all([
      makeTeamsWorld(),
      seeTried({ locale: "en", tried: { cardId: "us-harassment-new-york", kind: "law" } }),
    ]);

    const theirs = foundRow(
      await db.query.lessons.findFirst({ where: { organizationId: world.organizationId } }),
    );

    const lessons = seen?.kind === "course" ? seen.lessons : [];

    expect(lessons.length).toBeGreaterThan(0);
    expect(lessons.every(({ id }) => id !== null)).toBe(true);
    await expect(openTriedLesson(theirs.id)).resolves.toBeNull();
    await expect(openTriedLesson("not-an-id")).resolves.toBeNull();
  });

  it("brings the conversation and the chat they had to the company they open, once", async () => {
    const [visitor, world] = await Promise.all([makeVisitor(), makeTeamsWorld()]);
    const { db: client, organizationId, people } = world;
    const { userId } = people.victor;
    const readyId = "hard-feedback";

    const given = await client.$count(
      tables.teamsAssignments,
      eq(tables.teamsAssignments.kind, "situation"),
    );

    const run = await visitor.as(() => start(readyId));
    const visit = { need: "give hard feedback", tried: { kind: "practice" as const, readyId } };

    const bring = () =>
      signedInAs(userId, () => visitor.as(() => bringVisit({ company: organizationId, visit })));

    const brought = await bring();
    const again = await bring();
    const moved = await client.query.practiceRuns.findMany({ where: { userId } });

    const lines = await client.$count(
      tables.practiceLines,
      eq(tables.practiceLines.runId, run ?? ""),
    );

    const mine = await signedInAs(userId, () =>
      runOwnCapability({ capability: listMyPractices, company: organizationId, sent: {} }),
    );

    expect(brought).toMatchObject({ kind: "practice" });
    expect(again).toStrictEqual(brought);
    expect(moved.map(({ id }) => id)).toStrictEqual([run]);
    expect(lines).toBe(1);
    expect(JSON.stringify(mine)).toContain("Lina Costa");

    await expect(
      client.$count(tables.teamsSituations, matching.teamsSituations({ isOpen: true, readyId })),
    ).resolves.toBe(0);

    await expect(
      client.$count(tables.teamsAssignments, eq(tables.teamsAssignments.kind, "situation")),
    ).resolves.toBe(given);
  });

  it("takes one of our courses to a company only when none of it is left to write", async () => {
    const [visitor, world] = await Promise.all([makeVisitor(), makeTeamsWorld({ isPaid: false })]);
    await startPaying(world);

    const [written, unwritten] = await Promise.all([
      makeCourse({ organizationId: null }),
      makeCourse({ contentStatus: "pending", organizationId: null }),
    ]);

    const bring = ({ chapterIds, courseId }: typeof written) =>
      signedInAs(world.people.writer.userId, () =>
        visitor.as(() =>
          bringVisit({
            company: world.address,
            visit: {
              need: "use Excel better",
              tried: { chapterIds, courseId, kind: "library", title: "Excel" },
            },
          }),
        ),
      );

    const before = await world.db.$count(tables.teamsTrainings);

    await expect(bring(unwritten)).resolves.toStrictEqual({
      chapterId: unwritten.chapterIds[0],
      kind: "library",
    });

    await expect(readHolds(world.organizationId)).resolves.toStrictEqual([]);
    await expect(world.db.$count(tables.teamsTrainings)).resolves.toBe(before);
    await expect(bring(written)).resolves.toMatchObject({ kind: "course" });
    await expect(readHolds(world.organizationId)).resolves.toStrictEqual([]);
  });
});
