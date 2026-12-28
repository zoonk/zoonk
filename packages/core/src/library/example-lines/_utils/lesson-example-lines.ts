import "server-only";
import { type CallWait } from "@zoonk/ai/provider-options";
import { generateExampleLines } from "@zoonk/ai/tasks/variants/example-lines";
import {
  MemoryCategory,
  type StepExampleLine,
  type StepKind,
  db,
  desc,
  matching,
  tables,
} from "@zoonk/db";
import { toUsageClaimTarget } from "../../../entitlements/_utils/usage-claim-target";
import { type RefusedUsage } from "../../../entitlements/contract";
import { unchanged, writeLearnerChange } from "../../../learner/_utils/write-learner-change";
import { markMemoryFactsUsed } from "../../../memory/_utils/mark-facts-used";
import { findMemoryForStep, findMemoryForTask } from "../../../memory/get-memory-for-task";
import { toProvenanceData } from "../../_utils/library-rows";
import { getLessonCountry } from "../../content-country";
import { stepsPlayableBy } from "../../lessons/lesson-versions";
import { safeParseStepContent } from "../../steps/contract/step-contract";
import { type ExampleLineContext, loadExampleLineContext } from "./example-line-context";
import { getExampleLineSlot } from "./example-line-slot";
import { meterExampleLines } from "./meter-example-lines";

export type LessonLines =
  | { status: "unauthorized" }
  | RefusedUsage
  | { canRequest: boolean; lines: StepExampleLine[]; status: "ready" };

export type ExampleLineFact = { id: string; statement: string };

export type LessonLinesInput = {
  country: string | null;
  context: ExampleLineContext;
  language: string;
  lessonId: string;
  userId: string;
  version: number;
};

const EARLIER_LINE_LIMIT = 8;

/**
 * Names no lesson topic: a topic pulls the check toward facts about that subject, so a developer's
 * coding lessons only ever got their software work, which repeats the screen.
 */
const EXAMPLE_LINE_NEED =
  "Write a personal example that shows a lesson's idea in a familiar part of the learner's life: their work, routine, home, hobbies or the sports and interests they follow";

/**
 * One claim per learner, lesson version and context: written ahead or asked for in the lesson, a
 * second write of the same lines is never charged again.
 */
export function toExampleLineClaimTarget({
  contextKey,
  lessonId,
  userId,
  version,
}: {
  contextKey: string;
  lessonId: string;
  userId: string;
  version: number;
}): string {
  return toUsageClaimTarget(`example-lines:${userId}:${lessonId}:${version}:${contextKey}`);
}

type SlotRow = { content: unknown; position: number };

function getSlot({ content, position }: SlotRow, opening?: string) {
  const parsed = safeParseStepContent("explanation", content);
  const slot = parsed.data && getExampleLineSlot({ content: parsed.data, opening, position });

  return slot && { ...slot, text: parsed.data.text };
}

function getOpening(step?: { content: unknown; kind: StepKind }): string | undefined {
  const opening = step?.kind === "hook" ? safeParseStepContent("hook", step.content).data : null;
  return opening?.variant === "text" ? opening.text : undefined;
}

export async function loadLessonOfStep({ stepId, userId }: { stepId: string; userId: string }) {
  const step = await db.query.steps.findFirst({
    where: { id: stepId, ...stepsPlayableBy(userId) },
    with: {
      lesson: {
        columns: { language: true },
        with: {
          homeChapter: { columns: {}, with: { homeCourse: { columns: { country: true } } } },
        },
      },
      skill: { columns: { country: true } },
    },
  });

  if (!step) {
    return null;
  }

  return {
    country: getLessonCountry({ course: step.lesson.homeChapter?.homeCourse, skill: step.skill }),
    hasSlot: step.kind === "explanation" && Boolean(getSlot(step)),
    kind: step.kind,
    language: step.lesson.language,
    lessonId: step.lessonId,
    version: step.version,
  };
}

export async function loadSlotScreens({
  lessonId,
  version,
}: {
  lessonId: string;
  version: number;
}) {
  const steps = await db.query.steps.findMany({
    columns: { content: true, id: true, kind: true, position: true },
    orderBy: { position: "asc" },
    where: { kind: { in: ["hook", "explanation"] }, lessonId, version },
  });

  const opening = getOpening(steps[0]);

  return steps.flatMap((step) => {
    const slot = step.kind === "explanation" && getSlot(step, opening);
    return slot ? [{ id: step.id, ...slot }] : [];
  });
}

export async function findMissingScreens({
  context,
  lessonId,
  userId,
  version,
}: Pick<LessonLinesInput, "context" | "lessonId" | "userId" | "version">) {
  const screens = await loadSlotScreens({ lessonId, version });
  const stepIds = screens.map((screen) => screen.id);

  const current = await db.query.stepExampleLines.findMany({
    where: { contextKey: context.key, stepId: { in: [...stepIds] }, userId },
  });

  const missing = screens.filter((screen) => !current.some((row) => row.stepId === screen.id));

  return { current, missing, stepIds };
}

async function loadEarlierLines({
  lessonId,
  userId,
}: {
  lessonId: string;
  userId: string;
}): Promise<string[]> {
  const rows = await db.query.stepExampleLines.findMany({
    columns: { text: true },
    limit: EARLIER_LINE_LIMIT,
    orderBy: (row) => [desc(row.updatedAt), desc(row.id)],
    where: { step: { lessonId: { ne: lessonId } }, text: { isNotNull: true }, userId },
  });

  return rows.flatMap((row) => row.text ?? []);
}

export async function pickExampleLineFacts({
  context,
  inStep = false,
  userId,
}: {
  context: ExampleLineContext;
  /** A workflow step lets a failed relevance check throw so it retries; a waiting learner gets the newest facts. */
  inStep?: boolean;
  userId: string;
}): Promise<ExampleLineFact[]> {
  if (context.facts.length === 0) {
    return [];
  }

  const find = inStep ? findMemoryForStep : findMemoryForTask;

  const picked = await find({
    analytics: { contentScope: "personal", distinctId: userId },
    candidateIds: context.facts.map((fact) => fact.id),
    categories: Object.values(MemoryCategory),
    need: EXAMPLE_LINE_NEED,
    userId,
  });

  return picked.map(({ id, statement }) => ({ id, statement }));
}

/** Claims before the model call and saves only while the learner's context is still the one written for. */
export async function writeLessonLines({
  pickedUsageId,
  country,
  context,
  facts,
  language,
  lessonId,
  userId,
  version,
  wait,
}: LessonLinesInput & {
  pickedUsageId?: string;
  /** Picked after the claim when absent, so a refused claim spends nothing. */
  facts?: ExampleLineFact[];
  wait: CallWait;
}): Promise<LessonLines> {
  const { current, missing, stepIds } = await findMissingScreens({
    context,
    lessonId,
    userId,
    version,
  });

  if (missing.length === 0) {
    return { canRequest: false, lines: current, status: "ready" };
  }

  const outcome = await meterExampleLines({
    interactive: wait === "learner",
    pickedUsageId,
    run: async () => {
      const picked = facts ?? (await pickExampleLineFacts({ context, userId }));

      const { data, provenance } = await generateExampleLines({
        analytics: { contentScope: "personal", distinctId: userId },
        country,
        earlierLines: [
          ...current.flatMap((row) => row.text ?? []),
          ...(await loadEarlierLines({ lessonId, userId })),
        ],
        facts: picked.map((fact) => fact.statement),
        goal: context.goal,
        language,
        learnerHomeCountry: context.learnerHomeCountry,
        preferences: context.preferences,
        screens: missing.map(({ idea, line, text }) => ({ idea, line, text })),
        wait,
      });

      return { data, picked, provenance };
    },
    targetId: toExampleLineClaimTarget({ contextKey: context.key, lessonId, userId, version }),
    userId,
  });

  if (outcome.status !== "ready") {
    return outcome;
  }

  const { data, picked, provenance } = outcome.value;
  const missingIds = missing.map((screen) => screen.id);

  return writeLearnerChange<LessonLines>({ userId }, async (tx) => {
    const fresh = await loadExampleLineContext({ client: tx, userId });

    if (fresh?.key !== context.key) {
      return unchanged({ canRequest: fresh !== null, lines: [], status: "ready" });
    }

    await markMemoryFactsUsed({
      client: tx,
      ids: picked.map((fact) => fact.id),
      now: new Date(),
      userId,
    });

    const removed = await tx
      .delete(tables.stepExampleLines)
      .where(
        matching.stepExampleLines({
          contextKey: { ne: context.key },
          stepId: { in: [...missingIds] },
          userId,
        }),
      );

    const created = await tx
      .insert(tables.stepExampleLines)
      .values(
        missing.map((screen, index) => ({
          ...toProvenanceData(provenance),
          contextKey: context.key,
          stepId: screen.id,
          text: data.lines[index] ?? null,
          userId,
        })),
      )
      .onConflictDoNothing();

    const lines = await tx.query.stepExampleLines.findMany({
      where: { contextKey: context.key, stepId: { in: [...stepIds] }, userId },
    });

    const result = { canRequest: false, lines, status: "ready" as const };

    if (!removed.rowCount && !created.rowCount) {
      return unchanged(result);
    }

    return result;
  });
}
