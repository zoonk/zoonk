import "server-only";
import { type QuestionFormat } from "@zoonk/ai/tasks/research/extract-question-formats";
import { type Goal, executeSql, prisma, sql } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { unchanged, writeLearnerChange } from "../../learner/_utils/write-learner-change";
import { type ExamStructure, examStructureSchema } from "./blueprint-contract";
import { type ExtractionDocument } from "./blueprint-passages";
import { toFormatDetails } from "./format-shares";
import { isPassageInDocument } from "./passage-check";

const noticeFormatsSchema = examStructureSchema.shape.formats;

export type NoticeFormats = Pick<ExamStructure, "formats" | "pastOptions">;

export function readNoticeFormats(details: unknown): NoticeFormats | null {
  const stored = isJsonObject(details) ? details.noticeFormats : null;
  const formats = noticeFormatsSchema.safeParse(stored).data;

  return formats && formats.length > 0 ? { formats, pastOptions: null } : null;
}

function toCitedFormat({
  documents,
  format,
}: {
  documents: readonly ExtractionDocument[];
  format: QuestionFormat;
}): ExamStructure["formats"][number] | null {
  const document = documents[format.document - 1];

  const found =
    document?.text && isPassageInDocument({ passage: format.passage, text: document.text });

  return document && found
    ? {
        citation: { passage: format.passage, sourceId: document.sourceId },
        description: format.description,
        kind: format.kind,
        options: format.options,
        ...toFormatDetails(format),
      }
    : null;
}

/** Internal workflow bridge: the goal must belong to the research run. */
export async function recordGoalNoticeFormats({
  documents,
  formats,
  goalId,
}: {
  documents: readonly ExtractionDocument[];
  formats: readonly QuestionFormat[];
  goalId: string;
}): Promise<void> {
  const cited = formats
    .map((format) => toCitedFormat({ documents, format }))
    .filter((format) => format !== null);

  if (cited.length === 0) {
    return;
  }

  const goal = await prisma.orm.public.Goal.where({ id: goalId }).first();

  if (!goal) {
    return;
  }

  await writeLearnerChange({ userId: goal.userId }, async (tx) => {
    const count = await executeSql(
      sql`
      UPDATE goals
      SET details = jsonb_set(details, '{noticeFormats}', ${JSON.stringify(cited)}::jsonb)
      WHERE id = ${goalId}::uuid
        AND details->'noticeFormats' IS DISTINCT FROM ${JSON.stringify(cited)}::jsonb
    `,
      tx,
    );

    if (count === 0) {
      return unchanged(null);
    }
  });
}

export function awaitsExamBlueprint(
  goal: Pick<Goal, "examBlueprintId" | "kind" | "targetLanguage">,
): boolean {
  return goal.kind === "exam" && goal.targetLanguage !== null && goal.examBlueprintId === null;
}

/** Internal workflow bridge: the goal must belong to the research run. */
export async function getPlacementExamWait(goalId: string): Promise<"blueprint" | null> {
  const goal = await prisma.orm.public.Goal.where({ id: goalId })
    .select("examBlueprintId", "kind", "targetLanguage")
    .include("plan", (plan) => plan.select("noticeWaitEndedAt"))
    .first();

  return goal && awaitsExamBlueprint(goal) && !goal.plan?.noticeWaitEndedAt ? "blueprint" : null;
}
