import { STAFF_READ_SCOPE } from "@zoonk/auth/cli-login-contract";
import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { lessonSkillFixture, libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { answerExplanationFixture } from "@zoonk/testing/fixtures/library-steps";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { isJsonObject } from "@zoonk/utils/json";
import { headers } from "next/headers";
import { describe, expect, it, vi } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { lessonPlace } from "../lesson-player/_test-utils/lesson-place";
import { lessonRunFixture } from "../lesson-player/_test-utils/lesson-run-fixture";
import { getPlayableLibraryLesson } from "../lesson-player/get-playable-library-lesson";
import { ballProgram, drawnLessonFixture } from "../library/drawings/_test-utils/drawn-lesson";
import { fakeStage } from "../library/drawings/_test-utils/fake-stage";
import { drawingOfScreens } from "../library/drawings/drawing-of-screens";
import { withStage } from "../library/drawings/page/open-stage";
import { CURRENT_STEPS } from "../library/lessons/lesson-versions";
import {
  applyFix,
  approve,
  proposeFix,
  proposedFix,
  revertInAdmin,
  signInProposer,
  sweepFirstVersion,
} from "./_test-utils/content-fix-steps";
import { proposeContentFix } from "./propose-content-fix";

vi.mock("../library/drawings/page/open-stage", () => ({
  withStage: vi.fn((_load: unknown, work: (stage: typeof fakeStage) => unknown) => work(fakeStage)),
}));

type Drawn = Awaited<ReturnType<typeof drawnLessonFixture>>;

function redraw({ lesson, words }: Pick<Drawn, "lesson" | "words">, edit: object = {}) {
  return {
    changes: [
      {
        id: lesson.id,
        model: "Lesson",
        setDrawing: { parts: null, program: ballProgram(), version: 1, words, ...edit },
      },
    ],
    reason: "The ball is too small to see.",
  };
}

async function currentLesson(lessonId: string) {
  const steps = await db.query.steps.findMany({
    orderBy: { position: "asc" },
    where: { lessonId, ...CURRENT_STEPS },
    with: { answerExplanations: true },
  });

  const drawing = foundRow(
    await db.query.lessonDrawings.findFirst({ where: { id: drawingOfScreens(steps) ?? "" } }),
  );

  return { drawing, steps };
}

describe("a drawn lesson's fix", () => {
  it("runs nothing for a login that may not propose", async () => {
    const drawn = await drawnLessonFixture();
    vi.mocked(withStage).mockClear();
    vi.mocked(headers).mockResolvedValue(new Headers());

    await expect(proposeContentFix(redraw(drawn))).resolves.toStrictEqual({
      status: "unauthorized",
    });

    await signInProposer([STAFF_READ_SCOPE]);

    await expect(proposeContentFix(redraw(drawn))).resolves.toStrictEqual({
      status: "missingScope",
    });

    expect(withStage).not.toHaveBeenCalled();
  });

  it("refuses a program that doesn't work, words that don't fit it, and a lesson as it is", async () => {
    const drawn = await drawnLessonFixture();
    const { lesson, program, words } = drawn;
    const [left, ...cases] = words.cases;
    await signInProposer();

    const refusals = await Promise.all(
      [
        { program: program.replace("50 + at", "nothingLikeThis + at") },
        { program: program.replace("<svg>", "<svg><script>alert(1)</script>") },
        { words: { ...words, cases: [{ ...left, state: { side: 1 } }, ...cases] } },
        {},
        { version: 2 },
      ].map(async (edit) => {
        const result = await proposeContentFix(redraw(drawn, edit));
        return result.status === "invalid" ? result.message : result.status;
      }),
    );

    expect(refusals).toStrictEqual([
      expect.stringContaining("nothingLikeThis is not defined"),
      expect.stringContaining("script"),
      expect.stringContaining("the drawing has no field “side”"),
      expect.stringContaining("this is the lesson as it is"),
      expect.stringContaining("the lesson is at 1 now"),
    ]);

    await expect(
      db.$count(tables.lessonDrawings, matching.lessonDrawings({ lessonId: lesson.id })),
    ).resolves.toBe(1);
  });

  it("puts one of ours that nobody drew yet on its first drawing", async () => {
    const { program, words } = await drawnLessonFixture();
    const lesson = await libraryLessonFixture({ contentStatus: "pending" });
    const skill = await skillFixture();
    await lessonSkillFixture({ lessonId: lesson.id, skillId: skill.id });
    await signInProposer();

    const fix = await proposeFix(redraw({ lesson, words }, { program, version: 0 }));
    await applyFix(fix.id);

    const { drawing, steps } = await currentLesson(lesson.id);

    expect(drawing).toMatchObject({ lessonId: lesson.id, program });
    expect(new Set(steps.map(({ skillId }) => skillId))).toStrictEqual(new Set([skill.id]));
  });

  it("publishes the approved drawing and words, and an undo brings both back after the old screens are gone", async () => {
    const drawn = await drawnLessonFixture();
    const { drawingId, lesson, program, steps, words } = drawn;
    const opening = foundRow(steps[0]);
    await Promise.all(steps.map(({ id }) => answerExplanationFixture({ stepId: id })));
    await signInProposer();

    const edited = { ...words, map: { ...words.map, what: "The side it lands on." } };
    const fix = await proposeFix(redraw(drawn, { program: ballProgram(9), words: edited }));
    const waiting = await currentLesson(lesson.id);

    expect(waiting.drawing.id).toBe(drawingId);
    expect(waiting.drawing.lookedAt).not.toBeNull();

    const { key } = await applyFix(fix.id);
    const fixed = await currentLesson(lesson.id);

    expect(fixed.drawing).toMatchObject({ model: "staff", program: ballProgram(9), words: edited });
    expect(fixed.steps.map(({ kind }) => kind)).toStrictEqual(steps.map(({ kind }) => kind));

    // Only a screen without the drawing still says and shows what it did.
    expect(fixed.steps.map(({ answerExplanations }) => answerExplanations.length)).toStrictEqual([
      1, 1, 0, 0, 0, 0,
    ]);

    expect(fixed.steps[0]).toMatchObject({ model: opening.model, version: 2 });

    await sweepFirstVersion(lesson.id);

    const undo = proposedFix(await revertInAdmin({ fixId: fix.id, reason: "It was fine." }));

    await expect(approve({ fixId: undo.id, key })).resolves.toMatchObject({
      fix: { status: "applied" },
    });

    const restored = await currentLesson(lesson.id);

    expect(restored.drawing).toMatchObject({ id: drawingId, program, words });

    expect(restored.steps.map(({ content }) => content)).toStrictEqual(
      steps.map(({ content }) => content),
    );

    await expect(
      db.query.lessons.findFirst({ columns: { summary: true }, where: { id: lesson.id } }),
    ).resolves.toMatchObject({ summary: { what: "Which side it falls on." } });
  });

  it("packs a lesson again with nothing edited once its drawing comes out different", async () => {
    const drawn = await drawnLessonFixture();
    await signInProposer();

    vi.mocked(withStage).mockImplementationOnce((_load, work) =>
      work({
        ...fakeStage,
        flatten: async (markups) => {
          const flat = await fakeStage.flatten(markups);
          return flat.map(({ day, night }) => ({ day: { ...day, height: 90 }, night }));
        },
      }),
    );

    const fix = await proposeFix(redraw(drawn));
    await applyFix(fix.id);
    const { drawing } = await currentLesson(drawn.lesson.id);

    expect(drawing).toMatchObject({ book: { height: 90 }, program: drawn.program });
  });

  it("leaves somebody halfway through on the version they started, drawing included", async () => {
    const drawn = await drawnLessonFixture();
    const { drawingId, lesson, steps } = drawn;
    const [halfway, newcomer] = await Promise.all([userFixture(), userFixture()]);
    const run = await lessonRunFixture({ lessonId: lesson.id, userId: halfway.id });

    await db
      .update(tables.learningEvents)
      .set({ place: lessonPlace(foundRow(steps[3]).id) })
      .where(eq(tables.learningEvents.id, run.id));

    await signInProposer();
    const fix = await proposeFix(redraw(drawn, { program: ballProgram(9) }));
    await applyFix(fix.id);

    const seenBy = async (userId: string) => {
      mockSession(userId);
      const played = await getPlayableLibraryLesson({ lessonId: lesson.id });
      return played?.status === "ready" ? played.lesson : null;
    };

    const kept = await seenBy(halfway.id);

    expect(kept?.drawing?.id).toBe(drawingId);
    expect(kept?.steps.map(({ id }) => id)).toStrictEqual(steps.map(({ id }) => id));

    const fresh = await seenBy(newcomer.id);

    expect(fresh?.drawing?.id).not.toBe(drawingId);
    expect(fresh?.drawing?.shapes[0]).toMatchObject({ height: 18 });
  });

  it.each([
    {
      edit: ({ words }: Drawn) => {
        const [left, ...cases] = words.cases;
        return { words: { ...words, cases: [{ ...left, after: "It landed." }, ...cases] } };
      },
      kept: [1, 1, 0, 1, 1, 1],
      what: "one case's words",
    },
    {
      edit: ({ program }: Drawn) => ({ program: program.replace("r={5}", "r={at === 1 ? 9 : 5}") }),
      kept: [1, 1, 1, 0, 0, 0],
      what: "how the drawing looks on one side",
    },
  ])(
    "keeps what was written about each screen that a change of $what leaves the same",
    async (one) => {
      const drawn = await drawnLessonFixture();
      const { lesson, steps } = drawn;
      await Promise.all(steps.map(({ id }) => answerExplanationFixture({ stepId: id })));
      await signInProposer();

      const fix = await proposeFix(redraw(drawn, one.edit(drawn)));
      await applyFix(fix.id);
      const { steps: fixed } = await currentLesson(lesson.id);

      expect(fixed.map(({ answerExplanations }) => answerExplanations.length)).toStrictEqual(
        one.kept,
      );
    },
  );

  it("refuses to change one of its screens alone", async () => {
    const { lesson, steps } = await drawnLessonFixture();
    const opening = foundRow(steps[0]);
    const content = isJsonObject(opening.content) ? opening.content : {};
    await signInProposer();

    const alone = [
      { id: opening.id, model: "Step", set: { content: { ...content, text: "A fall." } } },
      { id: lesson.id, model: "Lesson", setScreens: { screens: [{ id: opening.id }], version: 1 } },
    ];

    const refused = await Promise.all(
      alone.map((change) => proposeContentFix({ changes: [change], reason: "Shorter." })),
    );

    expect(refused).toStrictEqual(
      alone.map(() => ({
        message: expect.stringContaining("staff drawings get"),
        status: "invalid",
      })),
    );
  });
});
