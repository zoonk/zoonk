import { readFile } from "node:fs/promises";
import { prisma } from "@zoonk/db";
import { explained } from "@zoonk/testing/fixtures/activity-contents/activity-checks";
import { libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { libraryStepFixture, stepVariantFixture } from "@zoonk/testing/fixtures/library-steps";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { lessonStepAnswerSchema } from "../../lesson-player/contract";
import { loadMistakeReplays } from "../../mistakes/mistake-replay";
import { checkActivityAnswer } from "./activity-answers";
import { activityContentSchema } from "./activity-templates";

const argument = {
  check: explained(
    "“Too rash, too unadvised, too sudden” names the speed, and Juliet saying it herself ties the quote to the claim.",
  ),
  fields: {
    claim: "Romeo's love is impulsive.",
    evidence: [
      {
        citation: "Act 2, Scene 2",
        id: "e1",
        isStrong: true,
        quote: "It is too rash, too unadvised, too sudden.",
        why: "It names the speed.",
      },
      {
        citation: "Act 1, Scene 1",
        id: "e2",
        isStrong: false,
        quote: "O brawling love!",
        why: "It is about Rosaline.",
      },
    ],
    reasoning: [
      {
        id: "r1",
        isStrong: true,
        text: "Juliet herself sees the rush.",
        why: "It ties the quote to the claim.",
      },
      {
        id: "r2",
        isStrong: false,
        text: "Love is common in plays.",
        why: "It says nothing about Romeo.",
      },
    ],
  },
  prompt: "Build the argument.",
  template: "argumentBuilder",
};

function migrationSql(name: string) {
  return readFile(
    new URL(`../../../../db/src/prisma/migrations/${name}/migration.sql`, import.meta.url),
    "utf8",
  );
}

describe("argument migration", () => {
  it("keeps an old argument playable with its original selections, quote and citation", async () => {
    const migration = await migrationSql("20261218053835_migrate_argument_steps_to_slots");

    const reused = structuredClone(argument);
    reused.fields.reasoning[0]!.id = "e1";

    const [row, second] = await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`CREATE TEMP TABLE library_steps (kind text,content jsonb) ON COMMIT DROP`;
      await tx.$executeRaw`INSERT INTO library_steps VALUES ('activity',${JSON.stringify(argument)}::jsonb),('activity',${JSON.stringify(reused)}::jsonb)`;
      await tx.$executeRawUnsafe(migration);

      return tx.$queryRaw<
        { content: unknown }[]
      >`SELECT content FROM library_steps ORDER BY content #>> '{fields,slots,1,cards,0,id}' = 'r1' DESC`;
    });

    const content = activityContentSchema.parse(row?.content);
    const remapped = activityContentSchema.parse(second?.content);

    expect(remapped).toMatchObject({
      fields: { slots: [{}, { cards: [{ id: expect.not.stringMatching(/^e1$/u) }, {}] }] },
    });

    expect(content).toMatchObject({
      check: argument.check,
      fields: {
        lead: argument.fields.claim,
        slots: [
          { cards: [{ citation: "Act 2, Scene 2", text: argument.fields.evidence[0]?.quote }, {}] },
          {},
        ],
      },
      template: "slots",
    });

    expect(checkActivityAnswer(content, { ids: ["e1", "r1"], kind: "selection" })).toBe(true);
    expect(checkActivityAnswer(content, { ids: ["e1", "r2"], kind: "selection" })).toBe(false);
  });

  it("replays a mistake saved on an old argument, with the learner's answer on the same cards", async () => {
    const [user, lesson] = await Promise.all([userFixture(), libraryLessonFixture()]);

    const reused = structuredClone(argument);
    reused.fields.reasoning[0]!.id = "e1";

    const [step, removed] = await Promise.all([
      libraryStepFixture({ content: reused, kind: "activity", lessonId: lesson.id, position: 0 }),
      libraryStepFixture({ content: argument, kind: "activity", lessonId: lesson.id, position: 1 }),
    ]);

    await stepVariantFixture({ content: reused, stepId: step.id });

    const replayOf = (id: string, content: object) => ({
      kind: "lesson",
      lesson: {
        language: lesson.language,
        lessonId: lesson.id,
        level: lesson.level,
        step: {
          citation: null,
          content,
          id,
          image: null,
          imagePending: false,
          kind: "activity",
          marks: null,
          minTolerance: null,
          position: 0,
          roundedAnswer: null,
          skillId: null,
        },
        targetLanguage: null,
      },
    });

    const save = async (stepId: string, content: object, ids: string[]) => {
      const attempt = await prisma.attempt.create({
        data: {
          answer: { answer: { ids, kind: "selection" }, kind: "activity" },
          durationMs: 1000,
          fromLesson: true,
          hour: 9,
          isCorrect: false,
          localDate: new Date("2026-12-17"),
          stepId,
          userId: user.id,
          weekday: 4,
        },
      });

      return prisma.mistake.create({
        data: {
          attemptId: attempt.id,
          snapshot: {
            answer: "Love is common in plays.",
            question: "Build the argument.",
            replay: replayOf(stepId, content),
          },
          stepId,
          userId: user.id,
        },
      });
    };

    const [collided, orphan] = await Promise.all([
      save(step.id, reused, ["e2", "e1"]),
      save(removed.id, argument, ["e2", "r1"]),
    ]);

    await prisma.step.delete({ where: { id: removed.id } });

    await prisma.$executeRawUnsafe(
      await migrationSql("20261218053835_migrate_argument_steps_to_slots"),
    );

    await prisma.$executeRawUnsafe(
      await migrationSql("20261219013624_migrate_argument_copies_to_slots"),
    );

    const [library, variant, mistakes, replays] = await Promise.all([
      prisma.step.findUniqueOrThrow({ where: { id: step.id } }),
      prisma.stepVariant.findFirstOrThrow({ where: { stepId: step.id } }),
      prisma.mistake.findMany({
        include: { attempt: true },
        where: { id: { in: [collided.id, orphan.id] } },
      }),
      prisma.mistake
        .findMany({ where: { id: { in: [collided.id, orphan.id] } } })
        .then((rows) => loadMistakeReplays({ mistakes: rows, userId: user.id })),
    ]);

    const replayed = (mistakeId: string) => {
      const replay = replays.get(mistakeId);
      const played = replay?.kind === "lesson" ? replay.lesson.step : null;
      return activityContentSchema.parse(played && "content" in played ? played.content : null);
    };

    const pickedReasoning = (mistakeId: string) => {
      const answer = lessonStepAnswerSchema.parse(
        mistakes.find((mistake) => mistake.id === mistakeId)?.attempt?.answer,
      );

      return answer.kind === "activity" && answer.answer.kind === "selection"
        ? answer.answer.ids
        : [];
    };

    const libraryContent = activityContentSchema.parse(library.content);

    const reasoningId =
      libraryContent.template === "slots" ? libraryContent.fields.slots[1]?.cards[0]?.id : null;

    expect(reasoningId).not.toBe("e1");
    expect(activityContentSchema.parse(variant.content)).toStrictEqual(libraryContent);
    expect(replayed(collided.id)).toStrictEqual(libraryContent);
    expect(pickedReasoning(collided.id)).toStrictEqual(["e2", reasoningId]);

    for (const mistakeId of [collided.id, orphan.id]) {
      const content = replayed(mistakeId);
      const [, reasoning] = pickedReasoning(mistakeId);

      expect(content.template).toBe("slots");

      expect(
        checkActivityAnswer(content, { ids: pickedReasoning(mistakeId), kind: "selection" }),
      ).toBe(false);

      expect(checkActivityAnswer(content, { ids: ["e1", reasoning!], kind: "selection" })).toBe(
        true,
      );
    }
  });
});
