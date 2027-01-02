import { randomUUID } from "node:crypto";
import { type Lesson, db, eq, foundRow, matching, tables } from "@zoonk/db";
import { playableLessonFixture } from "@zoonk/testing/fixtures/playable-lessons";
import { describe, expect, it, vi } from "vitest";
import { answerScreen } from "../../lesson-player/_test-utils/answer-screen";
import { drawnLessonFixture } from "../../library/drawings/_test-utils/drawn-lesson";
import { fakeStage } from "../../library/drawings/_test-utils/fake-stage";
import { placeAt, playAs, writeCourse } from "../_test-utils/given-course";
import { takeAlone } from "../_test-utils/take-alone";
import { type Persona, type TeamsWorld, makeTeamsWorld } from "../_test-utils/teams-world";
import { runOwnCapability } from "../access/run-own-capability";
import { loadToPlay } from "./_utils/given-content";
import { countAlone } from "./count-alone";

vi.mock("../../library/drawings/page/open-stage", () => ({
  withStage: (_load: unknown, work: (stage: typeof fakeStage) => unknown) => work(fakeStage),
}));

const LAST = 2;
const SUPPORT = ["leo", "marcus", "nina", "noah", "priya", "writer"] as const;

function play(world: TeamsWorld, index: number, round = 1) {
  const lesson = world.refunds.lessons[index];
  const givenId = world.refunds.workOf("nina");
  const lessonId = lesson?.id ?? "";
  const playing = playAs(world, "nina", { givenId, lessonId, round });

  return {
    ...playing,
    answerAll: async (side: "right" | "wrong") => {
      const loaded = await loadToPlay({ lessonId, version: 1 });

      return Promise.all(
        (loaded?.lesson.steps ?? []).flatMap((step) => {
          const answer = answerScreen(step)[side];

          return answer
            ? [playing.answer({ answer, attemptId: randomUUID(), stepId: step.id })]
            : [];
        }),
      );
    },
    end: () => playing.finish(placeAt(lesson?.steps.at(-1)?.id ?? "")),
  };
}

/** Nina's course becomes this one lesson. */
async function giveOnly(world: TeamsWorld, lesson: Lesson) {
  const { trainingId, workOf } = world.refunds;
  await writeCourse(world, { lessons: [lesson], trainingId });
  return playAs(world, "nina", { givenId: workOf("nina"), lessonId: lesson.id });
}

const readWork = (world: TeamsWorld) =>
  world.db.query.teamsWorks
    .findFirst({ where: { id: world.refunds.workOf("nina") } })
    .then(foundRow);

describe("the start of a lesson", () => {
  it("answers everybody who opens it while a first screen begins the course", async () => {
    const world = await makeTeamsWorld();
    const [lesson] = world.refunds.lessons;
    const place = placeAt(lesson?.steps[1]?.id ?? "");

    const begin = async (persona: Persona) => {
      const givenId = world.refunds.workOf(persona);
      const { move, open } = playAs(world, persona, { givenId, lessonId: lesson?.id ?? "" });
      const openTwice = () => open().then(open);
      const opening = [openTwice(), openTwice(), openTwice()];
      const moved = await Promise.all([move(place), move(place), move(place)]);
      await Promise.all(opening);
      return moved.filter((status) => status === "updated").length;
    };

    // One after another, since who's signed in is one person for the whole test.
    const begun = await SUPPORT.reduce<Promise<number[]>>(
      async (earlier, persona) => [...(await earlier), await begin(persona)],
      Promise.resolve([]),
    );

    expect(begun).toStrictEqual(SUPPORT.map(() => 1));
  });
});

describe("the end of a lesson", () => {
  it("ends the course once, whichever of two devices says it first", async () => {
    const world = await makeTeamsWorld();
    await play(world, 0).answerAll("right");
    await play(world, 1).answerAll("wrong");
    await Promise.all([play(world, 0).end(), play(world, 1).end()]);
    await play(world, LAST).answerAll("right");

    const [one, other] = await Promise.all([play(world, LAST).end(), play(world, LAST).end()]);

    const [work, proofs] = await Promise.all([
      readWork(world),
      world.db.query.teamsProofs.findMany({ where: { workId: world.refunds.workOf("nina") } }),
    ]);

    expect(one).toMatchObject({ next: null, passed: true, proofId: proofs[0]?.id, waitsFor: [] });
    expect(other).toStrictEqual(one);
    expect(work).toMatchObject({ result: "passed" });
    expect(work.doneOn).not.toBeNull();
    expect(proofs).toHaveLength(1);
    expect(proofs[0]?.textHashes).toHaveLength(world.refunds.lessons.length);
  });

  it("lets a check be tried again, and tells the company only that it isn't passed yet", async () => {
    const world = await makeTeamsWorld();
    await play(world, LAST).answerAll("wrong");
    const first = await play(world, LAST).end();

    expect(first).toMatchObject({ passed: false, right: 0 });
    expect(first?.missed.length).toBeGreaterThan(0);
    await expect(readWork(world)).resolves.toMatchObject({ doneOn: null, result: "notYet" });

    await expect(play(world, LAST).open()).resolves.toMatchObject({ answers: [] });

    await expect(play(world, LAST).answerAll("right")).resolves.toContainEqual({
      status: "runEnded",
    });

    await play(world, LAST, 2).answerAll("right");

    // Whoever already knows it is done with the check alone, since no law fixes the time.
    await expect(play(world, LAST, 2).end()).resolves.toMatchObject({ next: null, passed: true });
    await expect(readWork(world)).resolves.toMatchObject({ result: "passed" });
  });

  it("never passes a check on answers nobody marked", async () => {
    const world = await makeTeamsWorld();
    const { lesson, steps } = await playableLessonFixture({ steps: ["check", "typedAnswer"] });
    const { answer, finish } = await giveOnly(world, lesson);

    const loaded = await loadToPlay({ lessonId: lesson.id, version: 1 });
    const [check] = loaded?.lesson.steps ?? [];
    const right = check && answerScreen(check).right;

    if (right) {
      await answer({ answer: right, attemptId: randomUUID(), stepId: steps[0]?.id ?? "" });
    }

    await answer({
      answer: { kind: "typedAnswer", text: "Whatever the shop decides that day" },
      attemptId: randomUUID(),
      stepId: steps[1]?.id ?? "",
    });

    await expect(finish(placeAt(steps[1]?.id ?? ""))).resolves.toMatchObject({ passed: false });
  });

  it("counts each thing somebody places on a lesson's drawing, not the whole board", async () => {
    const world = await makeTeamsWorld();
    const { lesson, steps } = await drawnLessonFixture();
    const board = steps.findLast(({ kind }) => kind === "activity")?.id ?? "";
    const { answer, finish } = await giveOnly(world, lesson);

    // The second of three goes to the other place.
    const pairs = Object.fromEntries([1, 2, 3].map((at) => [`situation-${at}`, "ending-2"]));

    await answer({
      answer: { answer: { kind: "assignment", pairs }, kind: "activity" },
      attemptId: randomUUID(),
      stepId: board,
    });

    await expect(finish(placeAt(steps.at(-1)?.id ?? ""))).resolves.toMatchObject({
      passed: false,
      right: 2,
      wrong: 1,
    });
  });

  it("starts at the version on the screen only while it's a new one", async () => {
    const world = await makeTeamsWorld();
    const lesson = world.refunds.lessons[0];
    const givenId = world.refunds.workOf("nina");
    const lessonId = lesson?.id ?? "";
    const long = new Date("2026-01-01");

    await db
      .update(tables.steps)
      .set({ retiredAt: long })
      .where(eq(tables.steps.lessonId, lessonId));

    await db
      .insert(tables.steps)
      .values(
        (lesson?.steps ?? []).map(({ content, kind, position }) => ({
          content: content ?? {},
          kind,
          lessonId,
          model: "test",
          position,
          promptVersion: "test",
          runId: "test",
          version: 2,
        })),
      );

    await expect(
      playAs(world, "nina", { givenId, lessonId, version: 1 }).move(
        placeAt(lesson?.steps[1]?.id ?? ""),
      ),
    ).rejects.toThrow("notFound");
  });
});

describe("a course they took alone before somebody gave it", () => {
  it("counts when they say so, and not once a lesson of it changed", async () => {
    const world = await makeTeamsWorld();
    const { db: client, refunds } = world;
    const [first] = refunds.lessons;

    await takeAlone(world);

    const count = () =>
      world.as("nina", () =>
        runOwnCapability({
          capability: countAlone,
          company: world.organizationId,
          sent: { givenId: refunds.workOf("nina") },
        }),
      );

    const change = (lessonVersion: number) =>
      client
        .update(tables.teamsOwnParts)
        .set({ lessonVersion })
        .where(
          matching.teamsOwnParts({
            lessonId: foundRow(first).id,
            trainingId: refunds.trainingId,
            workId: { isNull: true },
          }),
        );

    await change(7);

    await expect(count()).resolves.toStrictEqual({ reason: "nothingToCount", status: "refused" });

    await change(1);

    await expect(count()).resolves.toStrictEqual({ data: { isDone: true }, status: "ready" });
    await expect(readWork(world)).resolves.toMatchObject({ result: "passed" });
  });
});
