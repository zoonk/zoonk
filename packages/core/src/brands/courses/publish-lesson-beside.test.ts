import { found, prisma } from "@zoonk/db";
import { itemFixture } from "@zoonk/testing/fixtures/skills";
import { sourceFixture } from "@zoonk/testing/fixtures/sources";
import { describe, expect, it } from "vitest";
import { signInAs } from "../../_test-utils/brand-member";
import { type CompanyWorld, companyWorld } from "../../_test-utils/company-world";
import { undoBrandChanges } from "../changes/publish-brand-changes";
import { edited, keep, press, readLesson } from "./_test-utils/lesson-draft";
import { findLessonSources } from "./find-lesson-sources";
import { type LessonScreen } from "./get-brand-lesson";
import { type LessonDraft } from "./lesson-draft-contract";

type Entry = LessonDraft["screens"]["list"][number];
type Answers = NonNullable<LessonDraft["answers"]>;

async function ownWorld() {
  const world = await companyWorld();
  await signInAs(world.owner);
  return world;
}

function undo({ organizationId }: CompanyWorld, answer: object) {
  const batchId = "batchId" in answer ? answer.batchId : null;
  return undoBrandChanges({ input: { batchId }, organizationId });
}

function besides(screen: LessonScreen, change: Partial<LessonScreen["beside"]>): Entry {
  const pictureId = screen.picture?.id ?? null;
  const { beside, content, key } = screen;

  return {
    edit: {
      beside: { ...beside, ...change },
      content,
      pictureId,
      was: { beside, content, pictureId },
    },
    id: key,
  };
}

/** Everything people get back in the lesson, whichever rows hold it. */
async function readSaid(world: CompanyWorld) {
  const { questions, screens, topics } = await readLesson(world);

  return {
    drawings: screens.map((screen) => screen.drawings.length),
    questions: questions.map((question) => question.savedAnswers),
    screens: screens.map(({ beside, savedAnswers }) => ({
      beside,
      savedAnswers: savedAnswers.map(({ asked, text }) => ({ asked, text })),
    })),
    topics: topics.map((topic) => topic.name),
  };
}

async function explanationOf(world: CompanyWorld) {
  const lesson = await readLesson(world);
  const screen = lesson.screens.find(({ kind }) => kind === "explanation");

  if (!screen || typeof screen.content.text !== "string") {
    throw new Error("Expected an explanation");
  }

  return { lesson, screen, text: screen.content.text };
}

describe("what a lesson shows beside its words, changed by hand", () => {
  it("frames, underlines and says where it comes from, and one undo takes it all back", async () => {
    const world = await ownWorld();
    const { document, organizationId } = world;
    const source = await sourceFixture({ organizationId, title: "Bag guide" });

    await prisma.orm.public.BrandDocumentSource.create({
      documentId: document.id,
      sourceId: source.id,
    });

    const { lesson, screen, text } = await explanationOf(world);
    const before = await readSaid(world);
    const [underline = ""] = text.split(" ");

    const listed = await findLessonSources({
      lessonId: world.lessonId,
      organizationId,
      words: "bag",
    });

    expect(listed).toMatchObject({ sources: [{ id: source.id, title: "Bag guide" }] });

    const answer = await press({
      lesson,
      list: lesson.screens.map((row) =>
        row === screen
          ? besides(row, { example: text, source: { id: source.id, page: 2 }, underline })
          : keep(row),
      ),
      organizationId,
    });

    expect(answer).toMatchObject({ status: "published" });

    const shown = await explanationOf(world);

    expect(shown.screen).toMatchObject({
      beside: { example: text, source: { id: source.id, page: 2 }, underline },
      source: { title: "Bag guide" },
    });

    // The sentence it framed is gone, so the frame goes too instead of keeping the edit from people.
    const reworded = await press({
      lesson: shown.lesson,
      list: shown.lesson.screens.map((row) =>
        row === shown.screen
          ? edited(row, { ...row.content, text: "Another sentence." })
          : keep(row),
      ),
      organizationId,
    });

    expect(reworded).toMatchObject({ status: "published" });

    await expect(undo(world, reworded)).resolves.toMatchObject({ status: "published" });
    await expect(undo(world, answer)).resolves.toMatchObject({ status: "published" });
    await expect(readSaid(world)).resolves.toStrictEqual(before);
  });

  it("keeps a colleague's newer frame", async () => {
    const world = await ownWorld();
    const { organizationId } = world;
    const { lesson, screen, text } = await explanationOf(world);
    const [first = "", second = ""] = text.split(" ");

    const underlined = (underline: string) =>
      press({
        lesson,
        list: lesson.screens.map((row) =>
          row === screen ? besides(row, { underline }) : keep(row),
        ),
        organizationId,
      });

    await expect(underlined(first)).resolves.toMatchObject({ status: "published" });
    await expect(underlined(second)).resolves.toStrictEqual({ status: "changed" });

    const { screen: now } = await explanationOf(world);

    expect(now.beside.underline).toBe(first);
  });

  it("adds, changes and deletes what people get back, on a screen that changes too", async () => {
    const world = await ownWorld();
    const { buddyAnswer, drawing, organizationId, skillId } = world;
    const lesson = await readLesson(world);
    const before = await readSaid(world);
    const worked = lesson.screens.find(({ savedAnswers }) => savedAnswers.length > 0);

    if (!worked) {
      throw new Error("Expected a screen with an answer");
    }

    const answers: Answers = [
      {
        asked: { kind: "buddy", suggestion: "simpler" },
        placeId: worked.id,
        text: null,
        was: buddyAnswer.answer,
      },
      {
        asked: { kind: "buddy", suggestion: "deeper" },
        placeId: worked.id,
        text: "Send it the day you finish.",
        was: null,
      },
    ];

    const answer = await press({
      answers,
      deletedDrawings: [drawing.id],
      lesson,
      list: [
        ...lesson.screens.map((row) =>
          row === worked ? edited(row, { ...row.content, title: "Another title" }) : keep(row),
        ),
        {
          answers: [
            { asked: { kind: "buddy", suggestion: "example" }, text: "A tote for a book." },
          ],
          content: { text: "A jacket needs ten liters.", title: "Room for a jacket" },
          key: crypto.randomUUID(),
          kind: "explanation",
          pictureId: null,
        },
      ],
      organizationId,
      topics: [{ id: skillId, text: "Pack a bag", was: lesson.topics[0]?.name ?? "" }],
    });

    expect(answer).toMatchObject({ status: "published" });

    const now = await readLesson(world);
    const screen = now.screens[lesson.screens.indexOf(worked)];

    expect(now.topics).toMatchObject([{ isShared: false, name: "Pack a bag" }]);

    expect(screen).toMatchObject({
      drawings: [],
      savedAnswers: [
        {
          asked: { kind: "buddy", suggestion: "deeper" },
          isOwn: true,
          text: "Send it the day you finish.",
        },
      ],
    });

    expect(now.screens.at(-1)?.savedAnswers).toStrictEqual([
      { asked: { kind: "buddy", suggestion: "example" }, isOwn: true, text: "A tote for a book." },
    ]);

    expect(now.history[0]?.lines).toContainEqual({
      after: "Send it the day you finish.",
      before: null,
    });

    expect(now.history[0]?.id).toStrictEqual({ batchId: expect.any(String) });

    await expect(undo(world, answer)).resolves.toMatchObject({ status: "published" });
    await expect(readSaid(world)).resolves.toStrictEqual(before);
  });

  it("changes only what people get back, and leaves the screens they're on", async () => {
    const world = await ownWorld();
    const { bankItem, buddyAnswer, organizationId, skillId } = world;
    const lesson = await readLesson(world);
    const before = await readSaid(world);
    const typed = await itemFixture({ format: "typed", organizationId, skillId });

    const answers: Answers = [
      {
        asked: { kind: "buddy", suggestion: "simpler" },
        placeId: buddyAnswer.stepId,
        text: "Plainer.",
        was: buddyAnswer.answer,
      },
      {
        asked: { kind: "buddy", suggestion: "example" },
        placeId: buddyAnswer.stepId,
        text: "Like a bus ticket.",
        was: null,
      },
      {
        asked: { kind: "answer", words: "  Ten " },
        placeId: typed.id,
        text: "Ten is the day it's due.",
        was: null,
      },
    ];

    const answer = await press({ answers, lesson, organizationId });

    expect(answer).toMatchObject({ status: "published" });

    const now = await readLesson(world);

    expect(now.screens.map(({ id }) => id)).toStrictEqual(lesson.screens.map(({ id }) => id));

    expect(now.questions.find(({ id }) => id === typed.id)).toMatchObject({
      isTyped: true,
      savedAnswers: [{ asked: { kind: "answer", words: "ten" }, text: "Ten is the day it's due." }],
    });

    expect(now.questions.some(({ id }) => id === bankItem.id)).toBe(true);
    await expect(undo(world, answer)).resolves.toMatchObject({ status: "published" });

    await found(prisma.orm.public.Item.where({ id: typed.id }).deleteAll());

    await expect(readSaid(world)).resolves.toStrictEqual(before);
  });

  it("refuses what belongs to someone else, and keeps a newer answer", async () => {
    const world = await ownWorld();
    const theirs = await companyWorld();
    const { buddyAnswer, organizationId } = world;
    const lesson = await readLesson(world);
    const { screen, text } = await explanationOf(world);
    const before = await readSaid(world);
    const source = await sourceFixture({ organizationId: theirs.organizationId });

    await prisma.orm.public.BrandDocumentSource.create({
      documentId: theirs.document.id,
      sourceId: source.id,
    });

    const answers = await Promise.all([
      press({
        lesson,
        list: lesson.screens.map((row) =>
          row.id === screen.id
            ? besides(row, { source: { id: source.id, page: null } })
            : keep(row),
        ),
        organizationId,
      }),
      press({
        lesson,
        list: lesson.screens.map((row) =>
          row.id === screen.id ? besides(row, { example: `${text} And more.` }) : keep(row),
        ),
        organizationId,
      }),
      press({ deletedDrawings: [theirs.drawing.id], lesson, organizationId }),
      press({
        lesson,
        organizationId,
        topics: [{ id: theirs.skillId, text: "Mine", was: "Theirs" }],
      }),
      press({
        answers: [
          {
            asked: { kind: "buddy", suggestion: "simpler" },
            placeId: buddyAnswer.stepId,
            text: "Mine",
            was: "What it said before a colleague changed it",
          },
        ],
        lesson,
        organizationId,
      }),
    ]);

    expect(answers.filter((answer) => answer.status === "published")).toStrictEqual([]);
    await expect(readSaid(world)).resolves.toStrictEqual(before);

    await expect(
      findLessonSources({ lessonId: theirs.lessonId, organizationId, words: "" }),
    ).resolves.toStrictEqual({ status: "notFound" });

    const own = await findLessonSources({ lessonId: world.lessonId, organizationId, words: "" });
    const listed = own.status === "ready" ? own.sources.map(({ id }) => id) : [];

    expect(listed).not.toContain(source.id);
  });
});
