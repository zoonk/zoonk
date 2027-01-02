import {
  type ItemFormat,
  type Step,
  type StepKind,
  type TransactionClient,
  eq,
  foundRow,
  tables,
} from "@zoonk/db";
import { getContentOwner } from "../../library/_utils/content-organization";
import { saveQuestionItem } from "../../library/lessons/_utils/screen-question-item";
import { retireUnaskedQuestions } from "../../library/lessons/lesson-versions";
import { toCheckQuestion } from "../../library/steps/_utils/check-question";

export type ScreenRow = {
  item: { format: ItemFormat; id: string } | null;
  kind: StepKind;
  lesson: { targetLanguage: string | null };
  lessonId: string;
  retiredAt: Date | null;
  sentenceId: string | null;
  staged: boolean;
  wordId: string | null;
};

export const screenSelect = {
  columns: {
    kind: true,
    lessonId: true,
    retiredAt: true,
    sentenceId: true,
    staged: true,
    wordId: true,
  },
  with: {
    item: { columns: { format: true, id: true } },
    lesson: { columns: { targetLanguage: true, visibility: true } },
  },
} as const;

export function bankedCheckRef(step: ScreenRow): { checkItemId?: string } {
  return step.kind === "check" && step.item?.format === "multipleChoice"
    ? { checkItemId: step.item.id }
    : {};
}

export async function syncStepCheckQuestion(tx: TransactionClient, step: Step) {
  if (!step.itemId || step.kind !== "check") {
    return;
  }

  const previous = foundRow(
    await tx.query.items.findFirst({
      where: { id: step.itemId },
      with: { skill: { columns: { ownerId: true } } },
    }),
  );

  if (previous.format !== "multipleChoice") {
    return;
  }

  const lesson = foundRow(
    await tx.query.lessons.findFirst({
      columns: {
        language: true,
        organizationId: true,
        ownerId: true,
        stage: true,
        visibility: true,
      },
      where: { id: step.lessonId },
    }),
  );

  const question =
    !previous.retiredAt && !step.mediaAssetId && lesson.ownerId === previous.skill.ownerId
      ? toCheckQuestion(step.content)
      : null;

  const itemId = await saveQuestionItem(tx, {
    available: new Map([[previous.id, previous]]),
    contentOwner: getContentOwner(lesson),
    language: lesson.language,
    screen: { provenance: step, question, skillId: step.skillId },
    stage: lesson.stage,
  });

  if (itemId !== previous.id) {
    foundRow(
      await tx
        .update(tables.steps)
        .set({ itemId })
        .where(eq(tables.steps.id, step.id))
        .returning({ id: tables.steps.id }),
    );

    await retireUnaskedQuestions(tx, { itemIds: [previous.id] });
  }
}
