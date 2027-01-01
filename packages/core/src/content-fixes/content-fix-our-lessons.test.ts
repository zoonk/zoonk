import { randomUUID } from "node:crypto";
import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { describe, expect, it, vi } from "vitest";
import { signApproval } from "../../../auth/src/passkeys/_test-utils/passkey-authenticator";
import { signInStaffWithPasskey } from "../_test-utils/staff-approval";
import { drawnLessonFixture } from "../library/drawings/_test-utils/drawn-lesson";
import { fakeStage } from "../library/drawings/_test-utils/fake-stage";
import { drawingOfScreens } from "../library/drawings/drawing-of-screens";
import { CURRENT_STEPS } from "../library/lessons/lesson-versions";
import { requirements } from "../requirements/requirements";
import { courseOf } from "../teams/_test-utils/course-of";
import { makeTeamsWorld } from "../teams/_test-utils/teams-world";
import { systemDb } from "../teams/access/system-db";
import { keepOurTrainings } from "../teams/required/keep-our-trainings";
import { ZOONK_TEAMS_SLUG } from "../teams/zoonk-company";
import { signInProposer } from "./_test-utils/content-fix-steps";
import { PRIVATE_CONTENT } from "./_utils/resolved-change";
import { approveContentFixes, getContentFixApprovalOptions } from "./decide-content-fix";
import { proposeContentFix } from "./propose-content-fix";

vi.mock("../library/drawings/page/open-stage", () => ({
  withStage: vi.fn((_load: unknown, work: (stage: typeof fakeStage) => unknown) => work(fakeStage)),
}));

const SCREENS = [
  { content: { text: "Bea finds a wet floor by the door.", variant: "text" }, kind: "hook" },
  {
    content: { text: "A wet floor needs a sign before a mop.", title: "Sign first" },
    idea: 0,
    kind: "explanation",
  },
  {
    content: {
      options: [
        { isCorrect: true, reason: "Nobody slips while you're away.", text: "Put the sign out" },
        { isCorrect: false, reason: "Somebody slips meanwhile.", text: "Go and get the mop" },
      ],
      question: "Tom sees water by the fridge. What's first?",
    },
    idea: 0,
    kind: "check",
  },
  { kind: "summary" },
];

const IDEAS = [{ label: "Sign first", text: "A wet floor needs a sign before a mop." }];

function writes(id: string, screens: readonly object[] = SCREENS) {
  return { changes: [{ id, model: "Lesson", setScreens: { ideas: IDEAS, screens, version: 0 } }] };
}

/** A course of ours on a law nobody else's test has, with its lessons named and none written. */
async function nameOurCourse() {
  const [card] = requirements;

  if (!card) {
    throw new Error("Expected a card");
  }

  const cardId = `test-${randomUUID()}`;
  // One lesson and its last questions, which is all a course needs to open.
  const lesson = card.lessons.slice(0, 1);
  await keepOurTrainings({ cards: [{ ...card, id: cardId, languages: ["en"], lessons: lesson }] });

  const { id: organizationId } = foundRow(
    await db.query.organizations.findFirst({ where: { slug: ZOONK_TEAMS_SLUG } }),
  );

  const lessons = await db.query.lessons.findMany({
    orderBy: { identityKey: "asc" },
    where: { identityKey: { like: `teams-law:${cardId}:%` } },
  });

  const readTraining = () =>
    systemDb(db, organizationId)
      .query.teamsTrainings.findFirst({ where: { cardId }, with: { editions: true } })
      .then(foundRow);

  return { lessonIds: lessons.map(({ id }) => id), readTraining };
}

async function send(fixes: readonly object[]) {
  await signInProposer();
  return proposeContentFix({ fixes, reason: "The lessons of a law's course" });
}

async function sendAndApprove(fixes: readonly object[]) {
  const sent = await send(fixes);

  if (sent.status !== "proposed") {
    throw new Error(`Expected a proposal, got ${JSON.stringify(sent)}`);
  }

  const { key } = await signInStaffWithPasskey();

  const options = await getContentFixApprovalOptions({
    batchId: sent.batchId,
    fixIds: sent.fixes.map(({ id }) => id),
  });

  if (options.status !== "ready") {
    throw new Error(`Expected options, got ${JSON.stringify(options)}`);
  }

  const assertion = signApproval({ challenge: options.options.challenge, key });
  return approveContentFixes({ assertion, batchId: sent.batchId });
}

describe("the lessons staff write for our own company's courses", () => {
  it("are saved with one approval and no AI, and open the course with its last one", async () => {
    const { lessonIds, readTraining } = await nameOurCourse();
    const [last = "", ...others] = lessonIds.toReversed();

    await sendAndApprove(others.map((id) => writes(id)));

    await expect(readTraining()).resolves.toMatchObject({
      editions: [{ readyAt: null }],
      state: "draft",
    });

    const decided = await sendAndApprove([writes(last)]);

    expect(decided).toMatchObject({ fixes: [{ status: "applied" }] });

    await expect(readTraining()).resolves.toMatchObject({
      editions: [{ readyAt: expect.any(Date) }],
      state: "ready",
    });

    const fixes = await db.query.contentFixes.findMany({
      where: { unitId: { in: [...lessonIds] } },
    });

    expect(fixes.flatMap(({ media }) => media)).toStrictEqual([]);

    // Its question joins those people are asked again later.
    await expect(
      db.$count(tables.items, matching.items({ skill: { lessons: { lessonId: last } } })),
    ).resolves.toBe(1);
  });

  it("go on a drawing the same way, with no lesson there before it", async () => {
    const [{ lessonIds, readTraining }, { program, words }] = await Promise.all([
      nameOurCourse(),
      drawnLessonFixture(),
    ]);

    const [last = "", first = ""] = lessonIds.toReversed();
    const setDrawing = { parts: null, program, version: 0, words };

    const decided = await sendAndApprove([
      { changes: [{ id: first, model: "Lesson", setDrawing }] },
      writes(last),
    ]);

    expect(decided).toMatchObject({ fixes: [{ status: "applied" }, { status: "applied" }] });
    await expect(readTraining()).resolves.toMatchObject({ state: "ready" });

    const lesson = foundRow(
      await db.query.lessons.findFirst({
        where: { id: first },
        with: { skills: true, steps: { where: CURRENT_STEPS } },
      }),
    );

    await expect(
      db.query.lessonDrawings.findFirst({ where: { id: drawingOfScreens(lesson.steps) ?? "" } }),
    ).resolves.toMatchObject({ lessonId: first, program });

    expect(new Set(lesson.steps.map(({ skillId }) => skillId))).toStrictEqual(
      new Set([foundRow(lesson.skills).skillId]),
    );
  });

  it("never hold a screen our AI would check for each person", async () => {
    const { lessonIds } = await nameOurCourse();

    const typed = {
      content: { acceptedAnswers: ["sign"], explanation: "A sign.", question: "What's first?" },
      kind: "typedAnswer",
    };

    await expect(send([writes(lessonIds[0] ?? "", [...SCREENS, typed])])).resolves.toMatchObject({
      message: expect.stringContaining("screens[4].kind: our AI would check each typedAnswer"),
      status: "invalid",
    });
  });

  it("never name a drawing themselves, since nobody who approves could read where its answers are", async () => {
    const { lessonIds } = await nameOurCourse();

    const drawn = {
      content: {
        drawn: { drawing: randomUUID(), kind: "still", marks: [], place: 0, text: "Look here." },
        text: "Look here.",
        title: "The floor",
      },
      idea: 0,
      kind: "explanation",
    };

    await expect(send([writes(lessonIds[0] ?? "", [...SCREENS, drawn])])).resolves.toMatchObject({
      message: expect.stringContaining("content.drawn: leave it out"),
      status: "invalid",
    });
  });

  it("are the only ones: another company's lesson answers as any private one", async () => {
    const { organizationId } = await makeTeamsWorld();
    const { lessonIds } = await nameOurCourse();

    const theirs = foundRow(
      await db.query.lessons.findFirst({ where: { id: foundRow(lessonIds) } }),
    );

    await courseOf([theirs], { organizationId });
    await db.update(tables.lessons).set({ organizationId }).where(eq(tables.lessons.id, theirs.id));

    await expect(send([writes(theirs.id)])).resolves.toMatchObject({
      message: expect.stringContaining(PRIVATE_CONTENT),
      status: "invalid",
    });
  });
});
