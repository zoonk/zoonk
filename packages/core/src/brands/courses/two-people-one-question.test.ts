import { itemFixture } from "@zoonk/testing/fixtures/skills";
import { type JsonObject } from "@zoonk/utils/json";
import { describe, expect, it } from "vitest";
import { readLesson } from "./_test-utils/lesson-draft";
import { type Action, type Base, type Kind, type Send, findLost } from "./_test-utils/two-people";
import { type BrandLessonDetail } from "./get-brand-lesson";

const TYPED = {
  acceptedAnswers: ["eight days"],
  context: null,
  image: null,
  keyPoints: ["Eight days"],
  question: "Old question?",
  sampleAnswer: "Eight days.",
  visual: null,
};

function said(placeId: string, words: string, text: string | null, was: string | null = null) {
  return { asked: { kind: "answer" as const, words }, placeId, text, was };
}

function questionOf({ key }: Base, { questions }: BrandLessonDetail) {
  return questions.find((question) => question.key === key);
}

function explained(now: BrandLessonDetail, base: Base, words: string): string | undefined {
  return questionOf(base, now)?.savedAnswers.find(
    ({ asked }) => asked.kind === "answer" && asked.words === words,
  )?.text;
}

function onQuestion(send: Send): Record<string, Action> {
  const write =
    (change: (content: JsonObject, who: string) => JsonObject): Action["act"] =>
    (base, who) => {
      const content = questionOf(base, base.lesson)?.content ?? {};

      return send({
        lesson: base.lesson,
        questions: [{ content: change(content, who), id: base.key, was: content }],
      });
    };

  return {
    delete: {
      act: (base) => {
        const { content = {}, savedAnswers = [] } = questionOf(base, base.lesson) ?? {};
        const answers = savedAnswers.map(({ asked, text }) => ({ asked, text }));

        return send({
          lesson: base.lesson,
          questions: [{ id: base.key, isDeleted: true, was: { answers, content } }],
        });
      },
      holds: (now, base) => !questionOf(base, now),
    },
    edit: {
      act: write((content, who) => ({ ...content, question: `${who} question?` })),
      holds: (now, base, who) => questionOf(base, now)?.content.question === `${who} question?`,
    },
    explain: {
      act: ({ key, lesson }, who) =>
        send({ answers: [said(key, "nine", `${who} explained`)], lesson }),
      holds: (now, base, who) => explained(now, base, "nine") === `${who} explained`,
    },
    "reword and explain": {
      act: (base, who) => {
        const content = questionOf(base, base.lesson)?.content ?? {};

        return send({
          answers: [said(base.key, "nine", `${who} explained`)],
          lesson: base.lesson,
          questions: [
            { content: { ...content, sampleAnswer: `${who} days.` }, id: base.key, was: content },
          ],
        });
      },
      holds: (now, base, who) =>
        explained(now, base, "nine") === `${who} explained` &&
        questionOf(base, now)?.content.sampleAnswer === `${who} days.`,
    },
    "take out": {
      act: ({ key, lesson }) =>
        send({ answers: [said(key, "seven", null, "A day early.")], lesson }),
      holds: (now, base) => !explained(now, base, "seven"),
    },
    undo: {
      act: ({ undo }) => undo(),
      holds: (now, base) => questionOf(base, now)?.content.question === "Old question?",
    },
  };
}

const QUESTION: Kind = {
  actions: onQuestion,
  add: async (world, send, count) => {
    const { organizationId, skillId } = world;

    const items = await Promise.all(
      Array.from({ length: count }, () =>
        itemFixture({ content: TYPED, format: "typed", organizationId, skillId }),
      ),
    );

    const answers = items.map(({ id }) => said(id, "seven", "A day early."));
    await send({ answers, lesson: await readLesson(world) });
    return items.map(({ id }) => id);
  },
  change: (lesson, key) => ({
    lesson,
    questions: [{ content: { ...TYPED, question: "New question?" }, id: key, was: { ...TYPED } }],
  }),
};

const NAMES = ["delete", "edit", "explain", "reword and explain", "take out", "undo"];

describe("two people changing one practice question from the same version of its lesson", () => {
  it.each(NAMES)("loses nothing unsaid after someone else did this: %s", async (name) => {
    await expect(findLost(QUESTION, { isAtOnce: false, name })).resolves.toStrictEqual([]);
  });

  it.each(NAMES)("loses nothing unsaid while someone else does this: %s", async (name) => {
    await expect(findLost(QUESTION, { isAtOnce: true, name })).resolves.toStrictEqual([]);
  });
});
