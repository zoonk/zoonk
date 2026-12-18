import { randomUUID } from "node:crypto";
import { prisma } from "@zoonk/db";
import { type TutorQuestionKind } from "@zoonk/db/enums";
import { libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { libraryStepFixture } from "@zoonk/testing/fixtures/library-steps";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { getLearnedSuggestion } from "./learned-suggestion";

async function screen(
  text = "Light from **B** splits. Each drop has one color: a **spectral line**.",
) {
  const lesson = await libraryLessonFixture();

  return libraryStepFixture({
    content: { text, title: "Lines" },
    lessonId: lesson.id,
    position: 0,
  });
}

async function typed({
  kind,
  stepId,
  userId,
}: {
  kind: TutorQuestionKind;
  stepId: string;
  userId: string;
}) {
  const thread = await prisma.lessonQuestionThread.create({ data: { kind: "lesson", userId } });

  await prisma.lessonQuestion.create({
    data: {
      contextKind: "step",
      contextSnapshot: {},
      kind,
      libraryStepId: stepId,
      question: "Can you lay it out side by side?",
      requestFingerprint: "example",
      requestId: randomUUID(),
      status: "completed",
      stepNumber: 1,
      threadId: thread.id,
    },
  });
}

describe("the learned fourth suggestion", () => {
  it("counts questions across worked examples using the stored screen kind", async () => {
    const [reader, lesson] = await Promise.all([userFixture(), libraryLessonFixture()]);

    const [asked, other] = await Promise.all(
      [0, 1].map((position) =>
        libraryStepFixture({ kind: "workedExample", lessonId: lesson.id, position }),
      ),
    );

    const people = await Promise.all(Array.from({ length: 10 }, () => userFixture()));

    await Promise.all(
      people.map(({ id }) => typed({ kind: "steps", stepId: other!.id, userId: id })),
    );

    mockSession(reader.id);

    await expect(getLearnedSuggestion({ stepId: asked!.id })).resolves.toMatchObject({
      kind: "steps",
    });
  });

  it("offers the learner's own kind once they typed it 3 times in 2 lessons", async () => {
    const { id: userId } = await userFixture();
    const [first, second, asked] = await Promise.all([screen(), screen(), screen()]);
    mockSession(userId);

    await typed({ kind: "table", stepId: first.id, userId });
    await typed({ kind: "table", stepId: first.id, userId });

    await expect(getLearnedSuggestion({ stepId: asked.id })).resolves.toBeNull();

    await typed({ kind: "table", stepId: second.id, userId });

    await expect(getLearnedSuggestion({ stepId: asked.id })).resolves.toStrictEqual({
      kind: "table",
      language: expect.any(String),
      term: "spectral line",
    });
  });

  it("forgets the learner's kind while their memory is off", async () => {
    const { id: userId } = await userFixture();
    const [first, second] = await Promise.all([screen(), screen()]);
    await prisma.userLearningProfile.create({ data: { memoryEnabled: false, userId } });
    mockSession(userId);

    await Promise.all(
      [first, first, second].map((step) => typed({ kind: "steps", stepId: step.id, userId })),
    );

    const learned = await getLearnedSuggestion({ stepId: first.id });

    expect(learned?.kind).not.toBe("steps");
  });
});

describe("another learner's private screen", () => {
  it("gives nothing away, not even its term", async () => {
    const [owner, other] = await Promise.all([userFixture(), userFixture()]);
    const lesson = await libraryLessonFixture({ ownerId: owner.id, visibility: "private" });

    const step = await libraryStepFixture({
      content: { text: "A **secret term**.", title: "T" },
      lessonId: lesson.id,
      position: 0,
    });

    mockSession(other.id);

    await Promise.all(
      [0, 1, 2].map(() => typed({ kind: "why", stepId: step.id, userId: other.id })),
    );

    await expect(getLearnedSuggestion({ stepId: step.id })).resolves.toBeNull();
  });
});
