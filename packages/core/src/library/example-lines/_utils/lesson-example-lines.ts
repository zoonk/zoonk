import "server-only";
import { type CallWait } from "@zoonk/ai/provider-options";
import { generateExampleLines } from "@zoonk/ai/tasks/variants/example-lines";
import { MemoryCategory, type StepExampleLine, and, prisma, related } from "@zoonk/db";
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

function getSlot(content: unknown) {
  const parsed = safeParseStepContent("explanation", content);

  return parsed.success && parsed.data.exampleLineSlot
    ? { ...parsed.data.exampleLineSlot, text: parsed.data.text }
    : undefined;
}

export async function loadLessonOfStep({ stepId, userId }: { stepId: string; userId: string }) {
  const step = await prisma.orm.public.Step.where(stepsPlayableBy(userId))
    .where({ id: stepId })
    .include("lesson", (lessonRow) =>
      lessonRow
        .select("language")
        .include("homeChapter", (homeChapter) =>
          homeChapter
            .select("id")
            .include("homeCourse", (homeCourse) => homeCourse.select("country")),
        ),
    )
    .include("skill", (skill) => skill.select("country"))
    .first();

  if (!step) {
    return null;
  }

  const lesson = related(step.lesson);

  return {
    country: getLessonCountry({ course: lesson.homeChapter?.homeCourse, skill: step.skill }),
    hasSlot: step.kind === "explanation" && Boolean(getSlot(step.content)),
    kind: step.kind,
    language: lesson.language,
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
  const steps = await prisma.orm.public.Step.where({ kind: "explanation", lessonId, version })
    .orderBy((row) => row.position.asc())
    .select("content", "id")
    .all();

  return steps.flatMap((step) => {
    const slot = getSlot(step.content);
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

  const current = await prisma.orm.public.StepExampleLine.where((row) =>
    and(row.contextKey.eq(context.key), row.stepId.in(stepIds), row.userId.eq(userId)),
  ).all();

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
  const rows = await prisma.orm.public.StepExampleLine.where((row) =>
    and(
      row.step.some((step) => step.lessonId.neq(lessonId)),
      row.text.isNotNull(),
      row.userId.eq(userId),
    ),
  )
    .orderBy([(row) => row.updatedAt.desc(), (row) => row.id.desc()])
    .limit(EARLIER_LINE_LIMIT)
    .select("text")
    .all();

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

    const removed = await tx.orm.public.StepExampleLine.where((row) =>
      and(row.contextKey.neq(context.key), row.stepId.in(missingIds), row.userId.eq(userId)),
    ).deleteAndCount();

    const created = await tx.orm.public.StepExampleLine.createAndCount(
      missing.map((screen, index) => ({
        ...toProvenanceData(provenance),
        contextKey: context.key,
        stepId: screen.id,
        text: data.lines[index] ?? null,
        userId,
      })),
      { onConflict: "skip" },
    );

    const lines = await tx.orm.public.StepExampleLine.where((row) =>
      and(row.contextKey.eq(context.key), row.stepId.in(stepIds), row.userId.eq(userId)),
    ).all();

    const result = { canRequest: false, lines, status: "ready" as const };

    if (removed === 0 && created === 0) {
      return unchanged(result);
    }

    return result;
  });
}
