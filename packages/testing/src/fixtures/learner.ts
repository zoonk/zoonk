import { type Attempt, type LearnerSkill, type Mistake, db, foundRow, tables } from "@zoonk/db";
import { toUTCMidnight } from "@zoonk/utils/date";
import { getString } from "@zoonk/utils/json";
import { type FixtureAttrs } from "./_utils/fixture-attrs";
import { choiceItemContent, itemFixture, skillFixture } from "./skills";

const DEFAULT_ATTEMPT_DURATION_MS = 5000;

export async function learnerSkillFixture(
  attrs: FixtureAttrs<LearnerSkill> & Pick<LearnerSkill, "skillId" | "userId">,
) {
  return db.insert(tables.learnerSkills).values(attrs).returning().then(foundRow);
}

/** The local date, hour and weekday come from `answeredAt` in UTC. */
export async function attemptFixture(
  attrs: FixtureAttrs<Attempt, "answer"> & Pick<Attempt, "userId">,
) {
  const answeredAt = attrs.answeredAt ?? new Date();

  return db
    .insert(tables.attempts)
    .values({
      answer: { selectedIndex: 0 },
      durationMs: DEFAULT_ATTEMPT_DURATION_MS,
      fromLesson: Boolean(attrs.stepId),
      hour: answeredAt.getUTCHours(),
      isCorrect: true,
      localDate: toUTCMidnight(answeredAt),
      weekday: answeredAt.getUTCDay(),
      ...attrs,
      answeredAt,
    })
    .returning()
    .then(foundRow);
}

async function originalQuestion(attrs: Pick<Mistake, "itemId" | "stepId">): Promise<string> {
  if (attrs.stepId) {
    const step = await db.query.steps.findFirst({ where: { id: attrs.stepId } });

    if (step) {
      const question = getString(step.content, "question") ?? getString(step.content, "template");
      const context = getString(step.content, "context");

      if (question) {
        return [context, question].filter(Boolean).join("\n\n");
      }

      if (step.sentenceId && (step.kind === "reading" || step.kind === "listening")) {
        const link = await db.query.lessonSentences.findFirst({
          where: { lessonId: step.lessonId, sentenceId: step.sentenceId },
          with: { sentence: true },
        });

        if (link) {
          return step.kind === "reading" ? link.translation : link.sentence.sentence;
        }
      }

      if (step.wordId && step.kind === "translation") {
        const link = await db.query.lessonWords.findFirst({
          columns: { translation: true },
          where: { lessonId: step.lessonId, wordId: step.wordId },
        });

        if (link) {
          return link.translation;
        }
      }

      const target = getString(step.content, "targetText");

      if (target) {
        return [getString(step.content, "prompt"), target].filter(Boolean).join("\n\n");
      }
    }
  }

  if (attrs.itemId) {
    const item = await db.query.items.findFirst({
      columns: { content: true },
      where: { id: attrs.itemId },
    });

    if (item) {
      return (
        getString(item.content, "question") ??
        getString(item.content, "statement") ??
        "Test question?"
      );
    }
  }

  return "Test question?";
}

export async function mistakeFixture(
  attrs: FixtureAttrs<Mistake, "snapshot"> & Pick<Mistake, "userId">,
) {
  const question = await originalQuestion({
    itemId: attrs.itemId ?? null,
    stepId: attrs.stepId ?? null,
  });

  return db
    .insert(tables.mistakes)
    .values({ missedAt: attrs.createdAt, snapshot: { answer: "Wrong answer", question }, ...attrs })
    .returning()
    .then(foundRow);
}

export async function playableMistakeFixture(attrs: Parameters<typeof mistakeFixture>[0]) {
  const { id: skillId } = attrs.skillId ? { id: attrs.skillId } : await skillFixture();

  const item = await itemFixture({
    content: choiceItemContent(getString(attrs.snapshot, "question") ?? undefined),
    skillId,
  });

  return mistakeFixture({ ...attrs, itemId: item.id, skillId });
}
