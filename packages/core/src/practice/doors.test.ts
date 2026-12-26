import { markPracticeLine } from "@zoonk/ai/tasks/practice/mark-practice-line";
import { NO_MARKS } from "@zoonk/ai/tasks/practice/practice-marks";
import { foundRow, matching, tables } from "@zoonk/db";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { setAiPrice } from "../_test-utils/company-learner";
import { ask, get } from "../teams/_test-utils/ask-teams";
import { startPaying } from "../teams/_test-utils/paying-team";
import { type Persona, type TeamsWorld, makeTeamsWorld } from "../teams/_test-utils/teams-world";
import { endPractice } from "./end-practice";
import { hearLine } from "./hear-line";
import { joinColleague, openCode } from "./join-colleague";
import { listMyPractices } from "./list-practices";
import { seeColleaguePart } from "./play-colleague";
import { readHint } from "./practice-hint";
import { sofaArrivedTorn } from "./ready/sofa-arrived-torn";
import { seePractice } from "./see-practice";
import { showPractice } from "./show-practice";
import { startPractice } from "./start-practice";
import { startTry } from "./try-situation";

vi.mock("@zoonk/ai/tasks/practice/mark-practice-line", () => ({ markPracticeLine: vi.fn() }));

const [firstGoal, secondGoal] = sofaArrivedTorn.page.goals;

describe("the doors to a practice", () => {
  let world: TeamsWorld;

  beforeAll(async () => {
    world = await makeTeamsWorld();
    await startPaying(world);
  });

  beforeEach(() => setAiPrice());

  const see = (as: Persona, runId: string) =>
    get(world, { as, capability: seePractice, sent: { runId } });

  const startTogether = async (as: Persona, side: "answer" | "play") => {
    const { situationId } = world.practice;

    const { runId } = await get(world, {
      as,
      capability: startPractice,
      sent: { channel: "colleague", isHard: false, side, situationId, workId: null },
    });

    const { code } = await see(as, runId);

    if (!code) {
      throw new Error("Nobody could join it");
    }

    return { code, runId };
  };

  const join = (as: Persona, tried: string) =>
    get(world, { as, capability: joinColleague, sent: { code: tried } });

  const open = async (as: Persona, code: string) => {
    const answer = await world.as(as, () => openCode({ code, company: world.address }));
    return answer.status === "ready" ? answer.data : null;
  };

  const tryIt = (as: Persona) =>
    world.as(as, () =>
      startTry({
        channel: "chat",
        company: world.address,
        isHard: false,
        situationId: world.practice.situationId,
      }),
    );

  it("lets whoever writes a draft talk to it, and leaves no trace of it on any list", async () => {
    const { db, practice } = world;
    await db.update(tables.teamsSituations).set({ state: "draft" });

    const [writer, nina] = [await tryIt("writer"), await tryIt("nina")];
    await db.update(tables.teamsSituations).set({ state: "ready" });

    if (writer.status !== "ready") {
      throw new Error(`The try answered ${JSON.stringify(writer)}`);
    }

    const { runId } = writer.data;
    await get(world, { as: "writer", capability: endPractice, sent: { runId } });

    const [seen, listed, row, shown] = [
      await see("writer", runId),
      await get(world, { as: "writer", capability: listMyPractices }),
      await db.query.practiceRuns.findFirst({ where: { id: runId } }),
      await ask(world, {
        as: "writer",
        capability: showPractice,
        sent: { runId, toId: world.people.leo.id },
      }),
    ];

    expect(nina).toStrictEqual({ status: "forbidden" });
    expect(seen).toMatchObject({ end: { counts: false }, tryOf: practice.situationId });
    expect(listed.mine).toStrictEqual([]);
    expect(row?.situationId).toBeNull();
    expect(shown).toStrictEqual({ reason: "notToShow", status: "refused" });
  });

  it("puts whoever has the code on the other side, with the same secret, and finishes what both were given", async () => {
    const { db, people, practice } = world;
    const { situationId } = practice;

    const { id: assignmentId } = foundRow(
      await db
        .insert(tables.teamsAssignments)
        .values({ kind: "situation", situationId })
        .returning(),
    );

    const work = foundRow(
      await db
        .insert(tables.teamsWorks)
        .values({ assignmentId, kind: "situation", personId: people.marcus.id, situationId })
        .returning(),
    );

    const { code, runId } = await startTogether("nina", "answer");

    const invite = await open("marcus", code);

    const joined = await join("marcus", code);
    const again = await join("marcus", code);
    const theirs = joined.runId ?? "";
    const third = await ask(world, { as: "priya", capability: joinColleague, sent: { code } });

    const [first, second, part, peek] = [
      await see("nina", runId),
      await see("marcus", theirs),
      await get(world, { as: "marcus", capability: seeColleaguePart, sent: { runId: theirs } }),
      await ask(world, { as: "nina", capability: seeColleaguePart, sent: { runId } }),
    ];

    await get(world, { as: "marcus", capability: endPractice, sent: { runId: theirs } });
    await get(world, { as: "nina", capability: endPractice, sent: { runId } });

    const [ended, done] = [
      await db.query.practiceRuns.findMany({ where: { id: { in: [runId, theirs] } } }),
      await db.query.teamsWorks.findFirst({ where: { id: work.id } }),
    ];

    const lines = await db.$count(
      tables.practiceLines,
      matching.practiceLines({ runId: { in: [runId, theirs] } }),
    );

    const late = await ask(world, { as: "priya", capability: joinColleague, sent: { code } });

    expect(invite).toMatchObject({
      invite: { by: "Nina Park", part: { hides: part.hides }, side: "play" },
      isPaused: false,
    });

    expect(again).toStrictEqual(joined);
    expect(third).toStrictEqual({ reason: "taken", status: "refused" });
    expect(first).toMatchObject({ code: null, partner: "Marcus Lee", side: "answer" });
    expect(second).toMatchObject({ code: null, partner: "Nina Park", side: "play" });
    expect(sofaArrivedTorn.page.secrets.map(({ hides }) => hides)).toContain(part.hides);
    expect(peek).toStrictEqual({ status: "notFound" });
    expect(done?.practicedOn).not.toBeNull();
    expect(JSON.stringify(ended)).not.toMatch(/Nina|Marcus/u);
    expect(lines).toBe(0);
    expect(late).toStrictEqual({ data: { runId: null }, status: "ready" });
  });

  it("lets only one of two phones that send the same code at once in", async () => {
    const { code } = await startTogether("leo", "play");

    const answers = await Promise.all(
      (["priya", "noah"] as const).map((as) =>
        ask(world, { as, capability: joinColleague, sent: { code } }),
      ),
    );

    expect(answers.map(({ status }) => status).toSorted()).toStrictEqual(["ready", "refused"]);
  });

  it("pauses somebody after five wrong codes, even sent at once, and then the right one opens nothing", async () => {
    const { code } = await startTogether("leo", "play");

    const wrong = Array.from({ length: 12 }, (_, index) => String(index).padStart(6, "0")).filter(
      (guess) => guess !== code,
    );

    const guesses = await Promise.all(wrong.map((tried) => open("writer", tried)));
    const right = await open("writer", code);

    const joined = await get(world, { as: "writer", capability: joinColleague, sent: { code } });

    const somebodyElse = await open("noah", code);

    expect(guesses.filter((answer) => answer?.isPaused === false)).toHaveLength(5);
    expect(right).toStrictEqual({ invite: null, isPaused: true });
    expect(joined).toStrictEqual({ runId: null });

    expect(somebodyElse).toMatchObject({
      invite: { by: "Leo Martins", part: null },
      isPaused: false,
    });
  });

  it("counts a wrong code sent to start with too, and one old link loaded again only once", async () => {
    const { code } = await startTogether("leo", "play");

    const reloads = Array.from({ length: 6 }, () => "000001");
    const five = ["000002", "000003", "000004", "000005", "000006"];

    await reloads.reduce<Promise<unknown>>(
      async (earlier, tried) => [await earlier, await join("carla", tried)],
      Promise.resolve(),
    );

    await Promise.all(five.map((tried) => join("elena", tried)));

    const [afterReloads, afterFive] = [await join("carla", code), await join("elena", code)];

    expect(afterReloads.runId).not.toBeNull();
    expect(afterFive).toStrictEqual({ runId: null });
  });

  it("says the first goal still to do, and nothing to whoever started hard", async () => {
    vi.mocked(markPracticeLine).mockResolvedValue({
      data: { danger: null, marks: { ...NO_MARKS, asked: true, goalsMet: [0] } },
    } as Awaited<ReturnType<typeof markPracticeLine>>);

    const company = world.address;

    const start = async (isHard: boolean) => {
      const { runId } = await get(world, {
        as: "carla",
        capability: startPractice,
        sent: { channel: "chat", isHard, situationId: world.practice.situationId, workId: null },
      });

      return runId;
    };

    const hint = (runId: string) => world.as("carla", () => readHint({ company, runId }));

    const easy = await start(false);
    const before = await hint(easy);

    await world.as("carla", () =>
      hearLine({
        company,
        requestId: "019b4d5e-7a10-7c3e-9f00-0000000000b2",
        runId: easy,
        text: "When do you need it?",
      }),
    );

    const after = await hint(easy);
    const hard = await hint(await start(true));

    expect(before).toMatchObject({ data: { goal: firstGoal } });
    expect(after).toMatchObject({ data: { goal: secondGoal } });
    expect(hard).toStrictEqual({ reason: "startedHard", status: "refused" });
  });
});
