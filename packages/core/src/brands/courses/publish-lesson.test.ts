import { type Lesson, prisma } from "@zoonk/db";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { itemFixture } from "@zoonk/testing/fixtures/skills";
import { describe, expect, it, vi } from "vitest";
import { signInAs } from "../../_test-utils/brand-member";
import { type CompanyWorld, companyWorld } from "../../_test-utils/company-world";
import * as applying from "../../content-fixes/_utils/apply-approved-fix";
import { CURRENT_STEPS } from "../../library/lessons/lesson-versions";
import { publishBrandChanges, undoBrandChanges } from "../changes/publish-brand-changes";
import { edited, keep, option, press, question, readLesson } from "./_test-utils/lesson-draft";
import { getBrandLesson } from "./get-brand-lesson";
import { type LessonDraft } from "./lesson-draft-contract";
import { publishLesson } from "./publish-lesson";

vi.mock(import("../changes/publish-brand-changes"), async (load) => {
  const real = await load();
  return { ...real, publishBrandChanges: vi.fn(real.publishBrandChanges) };
});

async function ownWorld() {
  const world = await companyWorld();
  await signInAs(world.owner);
  return world;
}

function currentSteps(lessonId: string) {
  return prisma.step.findMany({
    include: { item: true },
    orderBy: { position: "asc" },
    where: { lessonId, ...CURRENT_STEPS },
  });
}

/** What people read in the lesson and are asked later, whichever rows hold it. */
async function readWhole(world: CompanyWorld) {
  const lesson = await readLesson(world);

  return {
    ideas: lesson.ideas,
    questions: lesson.questions.map(({ content }) => content),
    screens: lesson.screens.map(({ content, kind, picture }) => ({ content, kind, picture })),
  };
}

async function undo(world: CompanyWorld, answer: object) {
  const batchId = "batchId" in answer ? answer.batchId : null;

  return undoBrandChanges({ input: { batchId }, organizationId: world.organizationId });
}

/** An answer as practice keeps one, without an id. */
function practiced(text: string, isCorrect = false) {
  const { id: _id, ...row } = option(text, isCorrect);
  return row;
}

function lineOf(screen: { content: object } | undefined, field: string): unknown {
  return Object.entries(screen?.content ?? {}).find(([key]) => key === field)?.[1];
}

/** A lesson of the company's nobody has written, as adding one leaves it. */
async function unwrittenLesson(world: CompanyWorld): Promise<Lesson> {
  const added = await publishBrandChanges({
    input: {
      fixes: [
        {
          changes: [
            {
              create: {
                chapterId: world.chapterId,
                description: "What fits.",
                title: "Pick a bag",
              },
              model: "Lesson",
            },
          ],
        },
      ],
    },
    organizationId: world.organizationId,
  });

  expect(added).toMatchObject({ status: "published" });

  return prisma.lesson.findFirstOrThrow({
    where: { homeChapterId: world.chapterId, title: "Pick a bag" },
  });
}

describe("a lesson's whole content, changed by hand", () => {
  it("adds, moves and deletes screens in one press, and one undo brings it all back", async () => {
    const world = await ownWorld();
    const { organizationId } = world;
    const lesson = await readLesson(world);
    const [hook, explanation, worked, check] = lesson.screens;
    const before = await readWhole(world);

    if (!hook || !explanation || !worked || !check) {
      throw new Error("Expected four screens");
    }

    const answer = await press({
      lesson,
      list: [
        keep(hook),
        question(["Tote", "Pannier", "Backpack"], "Pannier"),
        edited(explanation, { ...explanation.content, title: "Room for a jacket" }),
        keep(check),
      ],
      organizationId,
    });

    expect(answer).toMatchObject({ status: "published" });

    const steps = await currentSteps(world.lessonId);

    expect(steps.map(({ kind }) => kind)).toStrictEqual(["hook", "check", "explanation", "check"]);

    const { screens } = await readLesson(world);

    expect(lineOf(screens[2], "title")).toBe("Room for a jacket");

    // Practice and review ask the new question too.
    expect(steps[1]?.item).toMatchObject({
      format: "multipleChoice",
      organizationId,
      retiredAt: null,
    });

    // Someone in the middle of the lesson finishes the version they opened.
    await expect(
      prisma.step.count({ where: { id: { in: world.stepIds }, retiredAt: { not: null } } }),
    ).resolves.toBe(world.stepIds.length);

    await expect(undo(world, answer)).resolves.toMatchObject({ status: "published" });
    await expect(readWhole(world)).resolves.toStrictEqual(before);

    await expect(
      prisma.item.findUniqueOrThrow({ where: { id: steps[1]?.itemId ?? "" } }),
    ).resolves.toMatchObject({ retiredAt: expect.any(Date) });
  });

  it("keeps the practice question in step with another right answer and other answers", async () => {
    const world = await ownWorld();
    const { lessonId, organizationId } = world;
    const { skillId } = await prisma.lessonSkill.findFirstOrThrow({ where: { lessonId } });

    // As a lesson is written: its question is the one practice asks.
    const asked = await itemFixture({ organizationId, skillId });

    await prisma.step.updateMany({
      data: { itemId: asked.id, skillId },
      where: { kind: "check", lessonId },
    });

    const lesson = await readLesson(world);
    const at = lesson.screens.findIndex((screen) => screen.kind === "check");
    const check = lesson.screens[at];

    if (!check) {
      throw new Error("Expected a question");
    }

    const content = { ...check.content, options: [option("a"), option("b", true), option("c")] };

    const answer = await press({
      lesson,
      list: lesson.screens.map((screen) =>
        screen === check ? edited(screen, content) : keep(screen),
      ),
      organizationId,
    });

    const steps = await currentSteps(lessonId);
    const now = steps[at];

    expect(answer).toMatchObject({ status: "published" });

    expect(now?.item?.content).toMatchObject({
      options: expect.arrayContaining([
        expect.objectContaining({ isCorrect: true, text: "b" }),
        expect.objectContaining({ isCorrect: false, text: "c" }),
      ]),
    });

    // What people answered stays with the question they were asked.
    expect(now?.itemId).not.toBe(asked.id);

    await expect(prisma.item.findUniqueOrThrow({ where: { id: asked.id } })).resolves.toMatchObject(
      { content: asked.content, retiredAt: expect.any(Date) },
    );

    await undo(world, answer);

    await expect(prisma.item.findUniqueOrThrow({ where: { id: asked.id } })).resolves.toMatchObject(
      { retiredAt: null },
    );
  });

  it("undoes one press after another, the newest first", async () => {
    const world = await ownWorld();
    const { organizationId } = world;
    const before = await readWhole(world);
    const lesson = await readLesson(world);
    const kept = lesson.screens.map((screen) => keep(screen));

    const first = await press({
      lesson,
      list: [...kept, question(["Tote", "Pannier"], "Tote")],
      organizationId,
    });

    const again = await readLesson(world);

    const second = await press({
      lesson: again,
      list: again.screens.slice(1).map((screen) => keep(screen)),
      organizationId,
    });

    await expect(undo(world, second)).resolves.toMatchObject({ fixes: [{ status: "applied" }] });

    await expect(undo(world, first)).resolves.toMatchObject({ fixes: [{ status: "applied" }] });
    await expect(readWhole(world)).resolves.toStrictEqual(before);

    const { history } = await readLesson(world);

    expect(history).toContainEqual(expect.objectContaining({ undone: true }));
  });

  it("puts a question right after a colleague's newer version of the lesson", async () => {
    const world = await ownWorld();
    const { organizationId } = world;
    const mine = await readLesson(world);
    const [, explanation] = mine.screens;

    if (!explanation) {
      throw new Error("Expected an explanation");
    }

    // The colleague's press gives every screen a new row while this person still types over the old.
    await press({
      lesson: mine,
      list: [question(["Tote", "Pannier"], "Tote"), ...mine.screens.map((screen) => keep(screen))],
      organizationId,
    });

    const list = mine.screens.map((screen) =>
      screen === explanation
        ? edited(screen, { ...screen.content, title: "Typed over the old one" })
        : keep(screen),
    );

    await expect(press({ lesson: mine, list, organizationId })).resolves.toMatchObject({
      status: "published",
    });

    const now = await readLesson(world);

    expect(now.screens).toHaveLength(mine.screens.length + 1);
    expect(lineOf(now.screens[2], "title")).toBe("Typed over the old one");
  });

  it("never writes over a colleague's newer words, and the rest goes live", async () => {
    const world = await ownWorld();
    const { organizationId } = world;
    const mine = await readLesson(world);
    const [, explanation, worked] = mine.screens;

    if (!explanation || !worked) {
      throw new Error("Expected an explanation and a worked example");
    }

    const write = (screen: typeof worked, change: object) =>
      mine.screens.map((row) =>
        row === screen ? edited(row, { ...row.content, ...change }) : keep(row),
      );

    await press({
      lesson: mine,
      list: write(explanation, { title: "The colleague's title" }),
      organizationId,
    });

    // The same line: theirs stays, and this person hears about it.
    await expect(
      press({
        lesson: mine,
        list: mine.screens.map((row) => {
          if (row === explanation) {
            return edited(row, { ...row.content, title: "My title" });
          }

          return row === worked ? edited(row, { ...row.content, title: "My example" }) : keep(row);
        }),
        organizationId,
      }),
    ).resolves.toMatchObject({ kept: [explanation.id], status: "published" });

    const now = await readLesson(world);

    expect(lineOf(now.screens[1], "title")).toBe("The colleague's title");
    expect(lineOf(now.screens[2], "title")).toBe("My example");

    // Another line of that same screen joins theirs.
    await expect(
      press({ lesson: mine, list: write(explanation, { text: "My own text." }), organizationId }),
    ).resolves.toMatchObject({ status: "published" });

    const both = await readLesson(world);

    expect(both.screens[1]?.content).toMatchObject({
      text: "My own text.",
      title: "The colleague's title",
    });
  });

  it("publishes nothing over another list of screens, or over a deleted screen's newer words", async () => {
    const world = await ownWorld();
    const { organizationId } = world;
    const mine = await readLesson(world);
    const [hook, explanation, ...rest] = mine.screens;

    if (!hook || !explanation) {
      throw new Error("Expected two screens");
    }

    await press({
      lesson: mine,
      list: [
        keep(hook),
        edited(explanation, { ...explanation.content, title: "Theirs" }),
        ...rest.map((screen) => keep(screen)),
      ],
      organizationId,
    });

    const withoutIt = [keep(hook), ...rest.map((screen) => keep(screen))];

    await expect(press({ lesson: mine, list: withoutIt, organizationId })).resolves.toStrictEqual({
      status: "changed",
    });

    const seen = await readLesson(world);

    await press({
      lesson: seen,
      list: seen.screens.slice(1).map((screen) => keep(screen)),
      organizationId,
    });

    await expect(
      press({
        lesson: seen,
        list: seen.screens.toReversed().map((screen) => keep(screen)),
        organizationId,
      }),
    ).resolves.toStrictEqual({ status: "changed" });

    const now = await readLesson(world);

    expect(lineOf(now.screens[0], "title")).toBe("Theirs");
  });

  it("keeps a colleague's line saved while an older one is on its way", async () => {
    const world = await ownWorld();
    const { organizationId } = world;
    const lesson = await readLesson(world);

    const save = (title: string, extra: Parameters<typeof question>[0] = []) =>
      press({
        lesson,
        list: [
          ...lesson.screens.map((screen, index) =>
            index === 1 ? edited(screen, { ...screen.content, title }) : keep(screen),
          ),
          ...(extra[0] ? [question(extra, extra[0])] : []),
        ],
        organizationId,
      });

    const publish = vi.mocked(publishBrandChanges).getMockImplementation();

    vi.mocked(publishBrandChanges).mockImplementationOnce(async (change) => {
      await expect(save("The colleague's line.")).resolves.toMatchObject({ status: "published" });

      return publish?.(change) ?? { message: "No publisher", status: "invalid" };
    });

    await expect(save("The older line.", ["Tote", "Pannier"])).resolves.toStrictEqual({
      status: "changed",
    });

    const now = await readLesson(world);

    expect(lineOf(now.screens[1], "title")).toBe("The colleague's line.");
    expect(now.screens).toHaveLength(lesson.screens.length);
  });

  it("publishes new words on every screen of a long lesson", async () => {
    const world = await ownWorld();
    const { organizationId } = world;
    const lesson = await readLesson(world);

    const added = Array.from({ length: 12 }, (_, index) => ({
      content: { text: "Leave ten liters.", title: `Bag ${String(index)}` },
      kind: "explanation" as const,
      pictureId: null,
    }));

    await press({
      lesson,
      list: [...lesson.screens.map((screen) => keep(screen)), ...added],
      organizationId,
    });

    const long = await readLesson(world);

    const answer = await press({
      lesson: long,
      list: long.screens.map((screen) =>
        screen.kind === "explanation"
          ? edited(screen, { ...screen.content, title: "Another title" })
          : keep(screen),
      ),
      organizationId,
    });

    expect(answer).toMatchObject({ status: "published" });

    const { screens } = await readLesson(world);

    expect(screens.filter((screen) => lineOf(screen, "title") === "Another title")).toHaveLength(
      13,
    );
  });

  it("puts nothing live when a colleague changes a part of it as it's written", async () => {
    const world = await ownWorld();
    const { organizationId } = world;
    const lesson = await readLesson(world);

    const rename = (title: string, questions: LessonDraft["questions"] = []) =>
      press({
        lesson,
        list: lesson.screens.map((screen, index) =>
          index === 1 ? edited(screen, { ...screen.content, title }) : keep(screen),
        ),
        organizationId,
        questions,
      });

    const write = applying.applyFixesTogether;

    const race = vi.spyOn(applying, "applyFixesTogether").mockImplementationOnce(async (edit) => {
      await expect(rename("Theirs")).resolves.toMatchObject({ status: "published" });

      return write(edit);
    });

    const mine = await rename("Mine", [
      {
        content: { options: [practiced("Yes", true), practiced("No")], question: "Does it close?" },
      },
    ]);

    race.mockRestore();

    expect(mine).toStrictEqual({ status: "changed" });

    const now = await readLesson(world);

    expect(lineOf(now.screens[1], "title")).toBe("Theirs");
    expect(now.questions).toHaveLength(lesson.questions.length);
  });

  it("changes, adds and deletes what practice asks, and undoes the three together", async () => {
    const world = await ownWorld();
    const { organizationId } = world;
    const { skillId } = world.bankItem;
    await itemFixture({ organizationId, skillId });

    const lesson = await readLesson(world);
    const [first, second] = lesson.questions;
    const before = await readWhole(world);

    if (!first || !second) {
      throw new Error("Expected two practice questions");
    }

    const { options } = first.content;
    const rows = Array.isArray(options) ? options : [];

    const answer = await press({
      lesson,
      organizationId,
      questions: [
        {
          content: {
            ...first.content,
            options: [...rows, { ...practiced("New"), misconception: null }],
          },
          id: first.id,
          was: first.content,
        },
        { id: second.id, isDeleted: true, was: second.content },
        {
          content: {
            options: [practiced("Yes", true), practiced("No")],
            question: "Does it close?",
          },
        },
      ],
    });

    expect(answer).toMatchObject({ status: "published" });

    const { questions } = await readLesson(world);

    expect(questions).toHaveLength(2);
    expect(questions.map(({ content }) => content.question)).toContain("Does it close?");
    expect(questions.flatMap(({ content }) => content.options)).toHaveLength(rows.length + 3);

    await undo(world, answer);

    const undone = await readWhole(world);

    expect(undone.questions).toHaveLength(before.questions.length);
    expect(undone.questions).toStrictEqual(expect.arrayContaining(before.questions));
  });

  it("writes a lesson from nothing, once it asks something, and undoes it to nothing", async () => {
    const world = await ownWorld();
    const { organizationId } = world;
    const { id } = await unwrittenLesson(world);
    const place = { lessonId: id, organizationId };
    const lesson = await readLesson(place);

    const say = {
      content: { text: "A jacket needs ten liters.", title: "Room for a jacket" },
      kind: "explanation" as const,
      pictureId: null,
    };

    const recap = { content: {}, kind: "summary" as const, pictureId: null };
    const ideas = { list: [{ label: "Room", text: "Leave ten liters for a jacket." }], was: [] };

    expect(lesson).toMatchObject({ screens: [], writing: "pending" });

    await expect(press({ lesson, list: [say], organizationId })).resolves.toStrictEqual({
      status: "invalid",
    });

    const answer = await press({
      ideas,
      lesson,
      list: [say, question(["Tote", "Pannier"], "Pannier"), recap],
      organizationId,
    });

    expect(answer).toMatchObject({ status: "published" });

    const written = await readLesson(place);

    expect(written).toMatchObject({ ideas: ideas.list, writing: "completed" });

    expect(written.screens.at(-1)?.content).toStrictEqual({
      ideas: [{ text: ideas.list[0]?.text }],
    });

    // Nothing was asked of a model, so nothing is owed or held.
    await expect(prisma.brandHold.count({ where: { organizationId } })).resolves.toBe(0);

    await undo(world, answer);

    await expect(readLesson(place)).resolves.toMatchObject({ screens: [], writing: "pending" });
  });

  it("changes the map with its ideas, and draws nothing nobody asked for", async () => {
    const world = await ownWorld();
    const { lessonId, organizationId } = world;

    await prisma.lesson.update({
      data: {
        summary: {
          ideas: [
            {
              about: "What a jacket takes",
              iconId: crypto.randomUUID(),
              label: "Room",
              text: "Leave ten liters.",
            },
          ],
        },
      },
      where: { id: lessonId },
    });

    const lesson = await readLesson(world);

    const answer = await press({
      ideas: {
        list: [
          { from: 0, label: "Room", text: "Leave fifteen liters." },
          { label: "Weight", text: "Pack the heavy things low." },
        ],
        was: lesson.ideas,
      },
      lesson,
      organizationId,
    });

    expect(answer).toMatchObject({ status: "published" });

    const { summary } = await prisma.lesson.findUniqueOrThrow({ where: { id: lessonId } });

    // The line about the old words is gone with them.
    expect(summary).toMatchObject({
      ideas: [{ label: "Room", text: "Leave fifteen liters." }, { label: "Weight" }],
    });

    expect(JSON.stringify(summary)).not.toContain("What a jacket takes");
    await expect(prisma.followUp.count({ where: { userId: world.owner.id } })).resolves.toBe(0);
  });

  it("lets go of a sentence a question brought back once no screen says it", async () => {
    const world = await ownWorld();
    const { lessonId, organizationId } = world;
    const lesson = await readLesson(world);
    const [hook, explanation, worked, check] = lesson.screens;

    if (!hook || !explanation || !worked || !check) {
      throw new Error("Expected four screens");
    }

    const quote = "The electron doesn't circle the nucleus like a planet.";

    await prisma.step.update({
      data: { content: { ...check.content, basis: { position: 1, quote } } },
      where: { id: check.id },
    });

    const quoting = await readLesson(world);

    await expect(
      press({
        lesson: quoting,
        list: [
          quoting.screens[0],
          quoting.screens[2],
          quoting.screens[1],
          quoting.screens[3],
        ].flatMap((screen) => (screen ? [keep(screen)] : [])),
        organizationId,
      }),
    ).resolves.toMatchObject({ status: "published" });

    const moved = await currentSteps(lessonId);

    expect(moved.at(-1)?.content).toMatchObject({ basis: { position: 2, quote } });

    const seen = await readLesson(world);

    await expect(
      press({
        lesson: seen,
        list: seen.screens.map((screen, index) =>
          index === 2 ? edited(screen, { ...screen.content, text: "Other words." }) : keep(screen),
        ),
        organizationId,
      }),
    ).resolves.toMatchObject({ status: "published" });

    const now = await currentSteps(lessonId);

    expect(now.at(-1)?.content).toMatchObject({ basis: null });
    expect(now.at(-1)?.itemId).toBe(moved.at(-1)?.itemId);
  });

  it("publishes the same press once, however often it's sent", async () => {
    const world = await ownWorld();
    const { organizationId } = world;
    const lesson = await readLesson(world);
    const requestKey = crypto.randomUUID();

    const list = [
      ...lesson.screens.map((screen) => keep(screen)),
      question(["Tote", "Pannier"], "Tote"),
    ];

    const send = () => press({ lesson, list, organizationId, requestKey });
    const answers = await Promise.all([send(), send()]);

    answers.push(await send());

    expect(answers).toContainEqual(expect.objectContaining({ status: "published" }));

    const { screens } = await readLesson(world);

    expect(screens).toHaveLength(lesson.screens.length + 1);

    await expect(
      prisma.contentFix.count({ where: { organizationId, status: "applied" } }),
    ).resolves.toBe(1);
  });

  it("takes nothing of another company's, from a former member, or once the plan ends", async () => {
    const [world, theirs] = await Promise.all([companyWorld(), companyWorld()]);
    const { organizationId } = world;

    await signInAs(theirs.owner);
    const other = await readLesson(theirs);

    await signInAs(world.owner);
    const lesson = await readLesson(world);
    const [first, ...rest] = lesson.screens;
    const [stolen] = other.screens;
    const [asked] = other.questions;

    if (!first || !stolen || !asked) {
      throw new Error("Expected screens and a question");
    }

    const picture = await prisma.mediaAsset.create({
      data: {
        kind: "image",
        model: "test",
        organizationId: theirs.organizationId,
        promptVersion: "test",
        reuseKey: crypto.randomUUID(),
        runId: "test",
        url: "https://example.test/theirs.webp",
      },
    });

    const kept = rest.map((screen) => keep(screen));
    const image = { alt: "Theirs", prompt: "Theirs" };
    const before = await readWhole(world);

    const answers = await Promise.all([
      press({ lesson: other, list: [], organizationId }),
      press({ lesson: other, organizationId: theirs.organizationId }),
      press({ lesson, list: [keep(stolen), ...kept], organizationId }),
      press({
        lesson,
        list: [
          {
            edit: {
              content: { ...first.content, image },
              pictureId: picture.id,
              was: { content: first.content, pictureId: null },
            },
            id: first.id,
          },
          ...kept,
        ],
        organizationId,
      }),
      press({
        lesson,
        organizationId,
        questions: [{ id: asked.id, isDeleted: true, was: asked.content }],
      }),
      press({
        answers: [
          {
            asked: { kind: "answer", words: theirs.answerExplanation.normalizedAnswer },
            placeId: theirs.answerExplanation.stepId ?? "",
            text: "Mine",
            was: theirs.answerExplanation.explanation,
          },
        ],
        lesson,
        organizationId,
      }),
    ]);

    expect(answers.filter((answer) => answer.status === "published")).toStrictEqual([]);
    await expect(readWhole(world)).resolves.toStrictEqual(before);

    const list = [
      ...lesson.screens.map((screen) => keep(screen)),
      question(["Tote", "Pannier"], "Tote"),
    ];

    await prisma.subscription.deleteMany({ where: { referenceId: organizationId } });

    await expect(press({ lesson, list, organizationId })).resolves.toStrictEqual({
      status: "subscriptionNeeded",
    });

    await prisma.member.deleteMany({ where: { organizationId } });

    await expect(press({ lesson, list, organizationId })).resolves.toStrictEqual({
      status: "notFound",
    });

    await expect(getBrandLesson(world)).resolves.toStrictEqual({ status: "notFound" });

    await expect(publishLesson({ input: { lessonId: {} }, organizationId })).resolves.toStrictEqual(
      { status: "notFound" },
    );

    const { organization } = await brandSiteFixture();

    expect(organization.id).not.toBe(organizationId);
  });
});
