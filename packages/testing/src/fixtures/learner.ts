import { type Attempt, type LearnerSkill, type Mistake, prisma } from "@zoonk/db";
import { toUTCMidnight } from "@zoonk/utils/date";
import { getString } from "@zoonk/utils/json";
import { type FixtureAttrs, jsonAttrs } from "./_utils/fixture-attrs";
import { choiceItemContent, itemFixture, skillFixture } from "./skills";

const DEFAULT_ATTEMPT_DURATION_MS = 5000;

export async function learnerSkillFixture(
  attrs: FixtureAttrs<LearnerSkill> & Pick<LearnerSkill, "skillId" | "userId">,
) {
  return prisma.orm.public.LearnerSkill.create(attrs);
}

/** The local date, hour and weekday come from `answeredAt` in UTC. */
export async function attemptFixture(
  attrs: FixtureAttrs<Attempt, "answer"> & Pick<Attempt, "userId">,
) {
  const answeredAt = attrs.answeredAt ?? new Date();

  return prisma.orm.public.Attempt.create({
    answer: { selectedIndex: 0 },
    durationMs: DEFAULT_ATTEMPT_DURATION_MS,
    fromLesson: Boolean(attrs.stepId),
    hour: answeredAt.getUTCHours(),
    isCorrect: true,
    localDate: toUTCMidnight(answeredAt),
    weekday: answeredAt.getUTCDay(),
    ...jsonAttrs(attrs),
    answeredAt,
  });
}

async function originalQuestion(attrs: Pick<Mistake, "itemId" | "stepId">): Promise<string> {
  if (attrs.stepId) {
    const step = await prisma.orm.public.Step.where({ id: attrs.stepId }).first();

    if (step) {
      const question = getString(step.content, "question") ?? getString(step.content, "template");
      const context = getString(step.content, "context");

      if (question) {
        return [context, question].filter(Boolean).join("\n\n");
      }

      if (step.sentenceId && (step.kind === "reading" || step.kind === "listening")) {
        const link = await prisma.orm.public.LessonSentence.where({
          lessonId: step.lessonId,
          sentenceId: step.sentenceId,
        })
          .include("sentence")
          .first();

        if (link) {
          return step.kind === "reading" ? link.translation : link.sentence.sentence;
        }
      }

      if (step.wordId && step.kind === "translation") {
        const link = await prisma.orm.public.LessonWord.where({
          lessonId: step.lessonId,
          wordId: step.wordId,
        })
          .select("translation")
          .first();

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
    const item = await prisma.orm.public.Item.where({ id: attrs.itemId }).select("content").first();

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

  return prisma.orm.public.Mistake.create({
    missedAt: attrs.createdAt,
    snapshot: { answer: "Wrong answer", question },
    ...jsonAttrs(attrs),
  });
}

export async function playableMistakeFixture(attrs: Parameters<typeof mistakeFixture>[0]) {
  const { id: skillId } = attrs.skillId ? { id: attrs.skillId } : await skillFixture();

  const item = await itemFixture({
    content: choiceItemContent(getString(attrs.snapshot, "question") ?? undefined),
    skillId,
  });

  return mistakeFixture({ ...attrs, itemId: item.id, skillId });
}
