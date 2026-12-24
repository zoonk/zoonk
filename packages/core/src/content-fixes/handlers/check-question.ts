import {
  type ItemFormat,
  type Step,
  type StepKind,
  type TransactionClient,
  found,
  prisma,
  related,
} from "@zoonk/db";
import { getContentOwner } from "../../library/_utils/content-organization";
import { saveQuestionItem } from "../../library/lessons/_utils/screen-question-item";
import { retireUnaskedQuestions } from "../../library/lessons/lesson-versions";
import { toCheckQuestion } from "../../library/steps/_utils/check-question";

export type ScreenRow = {
  item: { format: ItemFormat; id: string } | null;
  kind: StepKind;
  lesson: { targetLanguage: string | null } | null;
  lessonId: string;
  retiredAt: Date | null;
  sentenceId: string | null;
  staged: boolean;
  wordId: string | null;
};

export const screenRow = prisma.orm.public.Step.fragment((step) =>
  step
    .select("content", "kind", "lessonId", "retiredAt", "sentenceId", "staged", "wordId")
    .include("item", (item) => item.select("format", "id"))
    .include("lesson", (lesson) => lesson.select("targetLanguage")),
);

export function bankedCheckRef(step: ScreenRow): { checkItemId?: string } {
  return step.kind === "check" && step.item?.format === "multipleChoice"
    ? { checkItemId: step.item.id }
    : {};
}

export async function syncStepCheckQuestion(tx: TransactionClient, step: Step) {
  if (!step.itemId || step.kind !== "check") {
    return;
  }

  const previous = await tx.orm.public.Item.where({ id: step.itemId })
    .include("skill", (skill) => skill.select("ownerId"))
    .firstOrThrow();

  if (previous.format !== "multipleChoice") {
    return;
  }

  const lesson = await tx.orm.public.Lesson.where({ id: step.lessonId })
    .select("language", "organizationId", "ownerId", "visibility")
    .firstOrThrow();

  const question =
    !previous.retiredAt && !step.mediaAssetId && lesson.ownerId === related(previous.skill).ownerId
      ? toCheckQuestion(step.content)
      : null;

  const itemId = await saveQuestionItem(tx, {
    available: new Map([[previous.id, previous]]),
    contentOwner: getContentOwner(lesson),
    language: lesson.language,
    screen: { provenance: step, question, skillId: step.skillId },
  });

  if (itemId !== previous.id) {
    await found(tx.orm.public.Step.where({ id: step.id }).updateAll({ itemId }));
    await retireUnaskedQuestions(tx, { itemIds: [previous.id] });
  }
}
