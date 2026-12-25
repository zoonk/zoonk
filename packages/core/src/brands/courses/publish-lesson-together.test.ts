import { db, eq, foundRow, tables } from "@zoonk/db";
import { itemFixture } from "@zoonk/testing/fixtures/skills";
import { sourceFixture } from "@zoonk/testing/fixtures/sources";
import { type JsonObject } from "@zoonk/utils/json";
import { describe, expect, it } from "vitest";
import { signInAs } from "../../_test-utils/brand-member";
import { type CompanyWorld, companyWorld } from "../../_test-utils/company-world";
import { proposeBrandChanges } from "../changes/propose-brand-changes";
import { publishBrandChanges, undoBrandChanges } from "../changes/publish-brand-changes";
import {
  edited,
  explanation,
  keep,
  option,
  press,
  question,
  readLesson,
} from "./_test-utils/lesson-draft";
import { type LessonDraft } from "./lesson-draft-contract";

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

function told(placeId: string, text: string | null, was: string | null = null): Answers[number] {
  return { asked: { kind: "buddy", suggestion: "example" }, placeId, text, was };
}

function toTitles(screens: readonly { content: JsonObject }[]) {
  return screens.map(({ content }) => content.title);
}

function kept(lesson: Awaited<ReturnType<typeof readLesson>>) {
  return lesson.screens.map((screen) => keep(screen));
}

describe("two people editing one lesson", () => {
  it("keeps what a teammate wrote for people to get back when a screen's addition is undone", async () => {
    const world = await ownWorld();
    const { organizationId } = world;
    const lesson = await readLesson(world);

    const added = await press({
      lesson,
      list: [...kept(lesson), explanation("Room for a jacket")],
      organizationId,
    });

    const longer = await readLesson(world);
    const [first] = longer.screens;

    await press({ answers: [told(first?.key ?? "", "A tote.")], lesson: longer, organizationId });

    await expect(undo(world, added)).resolves.toMatchObject({ fixes: [{ status: "applied" }] });

    const now = await readLesson(world);

    expect(now.screens).toHaveLength(lesson.screens.length);

    expect(now.screens[0]?.savedAnswers).toContainEqual({
      asked: { kind: "buddy", suggestion: "example" },
      isOwn: true,
      text: "A tote.",
    });
  });

  it("never keeps or brings back the words someone typed as an answer", async () => {
    const world = await ownWorld();
    const { organizationId } = world;
    const lesson = await readLesson(world);
    const [first] = lesson.screens;
    const words = "i owe my brother ninety euros";

    await db
      .insert(tables.answerExplanations)
      .values({
        explanation: "That's a debt, not an invoice.",
        generatedAt: new Date(),
        language: "en",
        model: "ours",
        normalizedAnswer: words,
        promptVersion: "test",
        runId: "test",
        stepId: first?.id,
      });

    const added = await press({
      lesson,
      list: [...kept(lesson), explanation("Room for a jacket")],
      organizationId,
    });

    const longer = await readLesson(world);

    expect(longer.screens[0]?.hiddenExplanations).toBe(1);

    await publishBrandChanges({
      input: {
        fixes: [
          { changes: [{ forget: true, id: longer.screens[0]?.id, model: "AnswerExplanation" }] },
        ],
      },
      organizationId,
    });

    await expect(undo(world, added)).resolves.toMatchObject({ fixes: [{ status: "applied" }] });

    const [explained, fixes] = await Promise.all([
      db.$count(tables.answerExplanations, eq(tables.answerExplanations.normalizedAnswer, words)),
      db.query.contentFixes.findMany({ where: { organizationId } }),
    ]);

    expect(explained).toBe(0);
    expect(JSON.stringify(fixes)).not.toContain(words);
  });

  it("refuses to undo a screen a teammate has written an answer for", async () => {
    const world = await ownWorld();
    const { organizationId } = world;
    const lesson = await readLesson(world);

    const added = await press({
      lesson,
      list: [...kept(lesson), explanation("Room for a jacket")],
      organizationId,
    });

    const longer = await readLesson(world);
    const last = longer.screens.at(-1)?.key ?? "";

    await press({ answers: [told(last, "A tote.")], lesson: longer, organizationId });

    await expect(undo(world, added)).resolves.toMatchObject({ status: "changed" });

    const { screens } = await readLesson(world);

    expect(screens.at(-1)).toMatchObject({ key: last, savedAnswers: [{ text: "A tote." }] });
  });

  it("keeps a deleted screen a teammate has cited or answered since", async () => {
    const world = await ownWorld();
    const { document, organizationId } = world;
    const source = await sourceFixture({ organizationId, title: "Bag guide" });

    await db
      .insert(tables.brandDocumentSources)
      .values({ documentId: document.id, sourceId: source.id });

    const lesson = await readLesson(world);
    const [first, second, third, ...rest] = lesson.screens;

    if (!first || !second || !third) {
      throw new Error("Expected three screens");
    }

    const { beside, content, id } = second;
    const was = { beside, content, pictureId: null };
    const cited = { ...was, beside: { ...beside, source: { id: source.id, page: 2 } }, was };

    await press({
      answers: [told(first.id, "A tote.")],
      lesson,
      list: lesson.screens.map((screen) =>
        screen === second ? { edit: cited, id } : keep(screen),
      ),
      organizationId,
    });

    const answer = await press({
      lesson,
      list: rest.map((screen) => keep(screen)),
      organizationId,
    });

    const now = await readLesson(world);

    expect(answer).toMatchObject({ status: "published" });
    // By the ids this person knows, since a newer version names each screen again.
    expect("kept" in answer && answer.kept).toStrictEqual([first.id, second.id]);

    expect(now.screens.map((screen) => screen.content)).toStrictEqual(
      [first, second, ...rest].map((screen) => screen.content),
    );
  });

  it("follows a teammate's new order, and says when both moved the same screens", async () => {
    const world = await ownWorld();
    const { organizationId } = world;
    const [first, second, third] = ["One", "Two", "Three"].map((title) => explanation(title));
    const start = await readLesson(world);

    if (!first || !second || !third) {
      throw new Error("Expected three screens");
    }

    await press({ lesson: start, list: [first, second, third], organizationId });

    const lesson = await readLesson(world);
    const [one, two, three] = kept(lesson);

    if (!one || !two || !three) {
      throw new Error("Expected three screens");
    }

    await press({ lesson, list: [two, one, three], organizationId });

    await expect(
      press({ lesson, list: [one, two, three, explanation("Four")], organizationId }),
    ).resolves.not.toHaveProperty("kept");

    const longer = await readLesson(world);

    expect(toTitles(longer.screens)).toStrictEqual(["Two", "One", "Three", "Four"]);

    await expect(
      press({ lesson, list: [three, one, two, explanation("Five")], organizationId }),
    ).resolves.toMatchObject({ kept: ["order"], status: "published" });

    const now = await readLesson(world);

    expect(toTitles(now.screens)).toStrictEqual(["Two", "Five", "One", "Three", "Four"]);
  });

  it("puts an explanation written with a question's new wording on the one people get next", async () => {
    const world = await ownWorld();
    const { organizationId, skillId } = world;

    const typed = await itemFixture({
      content: {
        acceptedAnswers: ["eight days"],
        context: null,
        image: null,
        keyPoints: ["Eight days"],
        question: "How long before it's due?",
        sampleAnswer: "Eight days.",
        visual: null,
      },
      format: "typed",
      organizationId,
      skillId,
    });

    const said = (words: string, text: string) => ({
      asked: { kind: "answer" as const, words },
      placeId: typed.id,
      text,
      was: null,
    });

    await press({
      answers: [said("nine", "That's a day early.")],
      lesson: await readLesson(world),
      organizationId,
    });

    const lesson = await readLesson(world);
    const asked = lesson.questions.find(({ id }) => id === typed.id)?.content ?? {};
    const reworded = { ...asked, question: "How many days do they have?" };

    await press({
      answers: [said("ten", "Ten is the day it's due.")],
      lesson,
      organizationId,
      questions: [{ content: reworded, id: typed.id, was: asked }],
    });

    const now = await readLesson(world);
    const next = now.questions.find(({ key }) => key === typed.id);

    expect(next).toMatchObject({
      content: { question: "How many days do they have?" },
      savedAnswers: expect.arrayContaining([
        expect.objectContaining({ text: "That's a day early." }),
        expect.objectContaining({ text: "Ten is the day it's due." }),
      ]),
    });

    // Someone still answering the old one reads what it said.
    await expect(
      db.query.answerExplanations.findMany({ where: { itemId: typed.id } }),
    ).resolves.toMatchObject([{ explanation: "That's a day early." }]);

    // A teammate who had the old one open edits the new one.
    await expect(
      press({
        lesson,
        organizationId,
        questions: [{ content: { ...asked, sampleAnswer: "Ten days." }, id: typed.id, was: asked }],
      }),
    ).resolves.toMatchObject({ status: "published" });

    const both = await readLesson(world);

    expect(
      both.questions.filter(({ content }) => content.sampleAnswer === "Ten days."),
    ).toMatchObject([{ content: { question: "How many days do they have?" } }]);
  });
});

describe("a change someone took back", () => {
  it("leaves a teammate's later explanation on the question that comes back", async () => {
    const world = await ownWorld();
    const { organizationId, skillId } = world;

    const content = {
      acceptedAnswers: ["eight days"],
      context: null,
      image: null,
      keyPoints: ["Eight days"],
      question: "How long before it's due?",
      sampleAnswer: "Eight days.",
      visual: null,
    };

    const { id } = await itemFixture({ content, format: "typed", organizationId, skillId });

    const reworded = await press({
      lesson: await readLesson(world),
      organizationId,
      questions: [{ content: { ...content, question: "How many days?" }, id, was: content }],
    });

    const text = "One day too many.";

    await press({
      answers: [{ asked: { kind: "answer", words: "nine" }, placeId: id, text, was: null }],
      lesson: await readLesson(world),
      organizationId,
    });

    const undone = await undo(world, reworded);

    expect(undone).toMatchObject({ fixes: [{ status: "applied" }] });

    const now = await readLesson(world);
    const back = now.questions.find(({ key }) => key === id);

    expect(back).toMatchObject({ content: { question: content.question }, id });
    expect(back?.savedAnswers.map((answer) => answer.text)).toStrictEqual([text]);

    // Taking the undo back too brings the new wording with what it says by now.
    await expect(undo(world, undone)).resolves.toMatchObject({ fixes: [{ status: "applied" }] });

    const later = await readLesson(world);
    const again = later.questions.find(({ key }) => key === id);

    expect(again).toMatchObject({ content: { question: "How many days?" } });
    expect(again?.savedAnswers.map((answer) => answer.text)).toStrictEqual([text]);
  });

  it("still takes back an explanation written before a new wording that was undone", async () => {
    const world = await ownWorld();
    const { organizationId, skillId } = world;

    const content = {
      acceptedAnswers: ["eight days"],
      context: null,
      image: null,
      keyPoints: ["Eight days"],
      question: "How long before it's due?",
      sampleAnswer: "Eight days.",
      visual: null,
    };

    const { id } = await itemFixture({ content, format: "typed", organizationId, skillId });

    const explained = await press({
      answers: [
        { asked: { kind: "answer", words: "seven" }, placeId: id, text: "A day early.", was: null },
      ],
      lesson: await readLesson(world),
      organizationId,
    });

    const reworded = await press({
      lesson: await readLesson(world),
      organizationId,
      questions: [{ content: { ...content, question: "How many days?" }, id, was: content }],
    });

    await undo(world, reworded);

    await expect(undo(world, explained)).resolves.toMatchObject({ fixes: [{ status: "applied" }] });

    const { questions } = await readLesson(world);

    expect(questions.find(({ key }) => key === id)?.savedAnswers).toStrictEqual([]);
  });

  it("asks a question once when its deletion is undone after someone added it again", async () => {
    const world = await ownWorld();
    const { organizationId } = world;
    const key = crypto.randomUUID();
    const { content } = question(["Yes", "No"], "Yes");

    const read = async () => {
      const { questions } = await readLesson(world);
      return questions.filter((asked) => asked.key === key);
    };

    await press({ lesson: await readLesson(world), organizationId, questions: [{ content, key }] });
    const [added] = await read();

    const deleted = await press({
      lesson: await readLesson(world),
      organizationId,
      questions: [
        { id: key, isDeleted: true, was: { answers: [], content: added?.content ?? {} } },
      ],
    });

    const mine = { ...content, question: "Does the bag close?" };

    await press({
      lesson: await readLesson(world),
      organizationId,
      questions: [{ content: mine, key }],
    });

    await expect(undo(world, deleted)).resolves.toMatchObject({ status: "changed" });
    await expect(read()).resolves.toMatchObject([{ content: { question: "Does the bag close?" } }]);
  });

  it("leaves an open draft its screen once a teammate's deletion is undone", async () => {
    const world = await ownWorld();
    const { organizationId } = world;
    const lesson = await readLesson(world);
    const [opening, second, ...rest] = lesson.screens;

    if (!opening || !second) {
      throw new Error("Expected two screens");
    }

    const deleted = await press({
      lesson,
      list: [opening, ...rest].map((screen) => keep(screen)),
      organizationId,
    });

    await undo(world, deleted);

    await press({
      lesson,
      list: [
        keep(opening),
        edited(second, { ...second.content, title: "Mine" }),
        ...rest.map((screen) => keep(screen)),
      ],
      organizationId,
    });

    const { screens } = await readLesson(world);

    expect(screens.map(({ key }) => key)).toStrictEqual(lesson.screens.map(({ key }) => key));
    expect(screens[1]?.content.title).toBe("Mine");
  });
});

describe("a press whose answer never came back", () => {
  it("adds nothing twice, sent again as it was or with more words", async () => {
    const world = await ownWorld();
    const { organizationId } = world;
    const lesson = await readLesson(world);
    const [opening, first, ...others] = lesson.screens;
    const requestKey = crypto.randomUUID();
    const screen = question(["Tote", "Pannier"], "Tote");

    const practice = {
      content: {
        options: [option("Yes", true), option("No")].map(({ id: _id, ...row }) => row),
        question: "Does it close?",
      },
      key: crypto.randomUUID(),
    };

    if (!opening || !first) {
      throw new Error("Expected two screens");
    }

    const withTitle = (title: string) => [
      keep(opening),
      edited(first, { ...first.content, title }),
      ...others.map((row) => keep(row)),
    ];

    const list = [...withTitle("Mine"), screen];
    const sent = { lesson, organizationId, questions: [practice] };

    await press({ lesson, list: withTitle("Theirs"), organizationId });

    const answer = await press({ ...sent, list, requestKey });

    expect(answer).toMatchObject({ kept: [first.id], status: "published" });

    // The same press again still names what a teammate changed first.
    await expect(press({ ...sent, list, requestKey })).resolves.toStrictEqual(answer);

    // And so does it after a reload, when the lesson already has their title and the new screen.
    const reloaded = await readLesson(world);

    await expect(press({ lesson: reloaded, organizationId, requestKey })).resolves.toStrictEqual(
      answer,
    );

    await expect(
      press({
        ...sent,
        list: [
          ...kept(lesson),
          { ...screen, content: { ...screen.content, question: "Which one fits?" } },
        ],
        questions: [
          { ...practice, content: { ...practice.content, question: "Does the bag close?" } },
        ],
      }),
    ).resolves.toMatchObject({ status: "published" });

    const now = await readLesson(world);

    expect(now.screens).toHaveLength(lesson.screens.length + 1);
    expect(now.screens.at(-1)?.content.question).toBe("Which one fits?");
    expect(now.questions).toHaveLength(lesson.questions.length + 1);
    expect(now.questions.at(-1)?.content.question).toBe("Does the bag close?");
  });
});

describe("how long a lesson gets", () => {
  it("is the same for a tool and a person, and one that's longer can still be corrected", async () => {
    const world = await ownWorld();
    const { lessonId, organizationId } = world;
    const lesson = await readLesson(world);
    const room = 30 - lesson.screens.length;

    const suggest = (count: number) =>
      proposeBrandChanges({
        input: {
          fixes: [
            {
              changes: [
                {
                  id: lessonId,
                  model: "Lesson",
                  setScreens: {
                    screens: [
                      ...lesson.screens.map(({ id }) => ({ id })),
                      ...Array.from({ length: count }, () => ({
                        content: { text: "Leave ten liters." },
                        kind: "explanation",
                      })),
                    ],
                    version: 1,
                  },
                },
              ],
            },
          ],
        },
        organizationId,
      });

    await expect(suggest(room + 1)).resolves.toMatchObject({
      message: expect.stringContaining("a lesson holds 30"),
      status: "invalid",
    });

    await expect(suggest(room)).resolves.toMatchObject({ status: "proposed" });

    const step = foundRow(
      await db.query.steps.findFirst({ where: { kind: "explanation", lessonId } }),
    );

    await db
      .insert(tables.steps)
      .values(
        Array.from({ length: room + 1 }, (_, index) => ({
          content: { text: "Leave ten liters." },
          contractVersion: step.contractVersion,
          kind: step.kind,
          lessonId,
          model: step.model,
          position: lesson.screens.length + index,
          promptVersion: step.promptVersion,
          runId: step.runId,
          version: step.version,
        })),
      );

    const long = await readLesson(world);
    const [opening, second, ...others] = long.screens;

    if (!opening || !second) {
      throw new Error("Expected two screens");
    }

    const list = [
      keep(opening),
      edited(second, { ...second.content, title: "Corrected" }),
      ...others.map((screen) => keep(screen)),
    ];

    await expect(press({ lesson: long, list, organizationId })).resolves.toMatchObject({
      status: "published",
    });

    await expect(
      press({ lesson: long, list: [...kept(long), explanation("More")], organizationId }),
    ).resolves.toStrictEqual({ status: "invalid" });
  });
});
