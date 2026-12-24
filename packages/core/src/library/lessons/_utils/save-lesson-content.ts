import "server-only";
import { type LessonSpec } from "@zoonk/ai/tasks/lesson-spec/lesson-spec-rules";
import { type LessonMap } from "@zoonk/ai/tasks/lesson-writer/written-lesson-schema";
import {
  type StepKind,
  type TransactionClient,
  and,
  executeSql,
  found,
  prisma,
  sql,
  toJson,
} from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { revalidateCourseContent } from "../../../cache/revalidate-course-content";
import { getLibraryLessonCacheTag } from "../../../cache/tags";
import { owePublishedLessonFigures } from "../../../lesson-questions/figures/claim-figures";
import { type LibraryProvenance } from "../../_utils/library-rows";
import {
  type SourceRead,
  reconcileLessonReviewFlags,
  saveStepSources,
} from "../../sources/content-review-flags";
import { toCheckQuestion } from "../../steps/_utils/check-question";
import { STEP_CONTRACT_VERSION } from "../../steps/contract/step-contract";
import { type ScreenMathItem } from "../../steps/written-screens";
import {
  CURRENT_STEPS,
  isCurrentStep,
  lockCurrentLessonVersion,
  retireUnaskedQuestions,
  startLessonVersion,
} from "../lesson-versions";
import { unmetCodeLanguages } from "./code-language-demand";
import { readLessonRepairBase } from "./lesson-repair-base";
import { lockPreparedScreens } from "./prepare-screens";
import { assertLessonSourcesReadable } from "./readable-sources";
import { parseScreenQuestion, saveQuestionItems, toScreenQuestion } from "./screen-question-item";
import { toStepData } from "./step-data";

class LessonPublicationLostError extends Error {
  override name = "LessonPublicationLostError";
}

export type ScreenProvenance = LibraryProvenance & { sources: readonly SourceRead[] };

export type LessonScreenToSave = {
  citation?: { page: number | null; sourceId: string } | null;
  kind: StepKind;
  content: object;
  mathItem: ScreenMathItem | null;
  standsAlone?: boolean;
  mediaAssetId?: string | null;
  skillId: string | null;
  provenance: ScreenProvenance;
};

async function writeScreens(
  tx: TransactionClient,
  {
    language,
    lessonId,
    screens,
    staged = false,
  }: { language: string; lessonId: string; screens: LessonScreenToSave[]; staged?: boolean },
): Promise<number> {
  await assertLessonSourcesReadable(tx, {
    lessonId,
    sourceIds: screens.flatMap(({ citation, provenance }) => [
      ...(citation ? [citation.sourceId] : []),
      ...provenance.sources.map((source) => source.sourceId),
    ]),
  });

  const questions = screens.map((screen) => ({
    provenance: screen.provenance,
    question:
      toScreenQuestion(screen.mathItem) ??
      (screen.kind === "check" && screen.standsAlone ? toCheckQuestion(screen.content) : null),
    skillId: screen.skillId,
  }));

  const itemIds = staged
    ? []
    : await saveQuestionItems(tx, { language, lessonId, screens: questions });

  const version = await startLessonVersion(tx, lessonId, { staged });

  const steps = await tx.orm.public.Step.select("id", "position").createAll(
    screens.map((screen, position) => ({
      ...toStepData({
        content: screen.content,
        contractVersion: STEP_CONTRACT_VERSION,
        itemId: itemIds[position] ?? null,
        kind: screen.kind,
        mediaAssetId: screen.mediaAssetId ?? null,
        position,
        provenance: screen.provenance,
        skillId: screen.skillId,
      }),
      lessonId,
      position,
      sourceId: screen.citation?.sourceId ?? null,
      sourcePage: screen.citation?.page ?? null,
      staged,
      stagedItem: staged ? (questions[position]?.question ?? undefined) : undefined,
      version,
    })),
  );

  await saveStepSources(
    tx,
    steps.map((step) => ({ id: step.id, sources: screens[step.position]?.provenance.sources })),
  );

  await retireUnaskedQuestions(tx, (step) => step.lessonId.eq(lessonId));

  if (!staged) {
    await reconcileLessonReviewFlags(tx, lessonId);
  }

  return version;
}

async function publishVersion(
  lessonId: string,
  write: (tx: TransactionClient) => Promise<number | null>,
): Promise<number | null> {
  const { data: version, error } = await safeAsync(() => prisma.transaction(write));

  if (error instanceof LessonPublicationLostError) {
    return null;
  }

  if (error) {
    throw error;
  }

  if (version !== null) {
    revalidateCourseContent([getLibraryLessonCacheTag(lessonId)]);
  }

  return version;
}

/**
 * Saves the screens under the run's claim, which stays running until the run reports the lesson
 * ready (`completeLessonContent`). Returns null when the claim was lost; otherwise the version.
 */
export async function saveLessonContent({
  directGoalId,
  language,
  lessonId,
  planGoalId,
  screens,
  spec,
  summary,
  workflowRunId,
}: {
  language: string;
  lessonId: string;
  directGoalId?: string;
  planGoalId?: string;
  screens: LessonScreenToSave[];
  spec?: LessonSpec;
  summary: LessonMap;
  workflowRunId: string;
}): Promise<number | null> {
  return publishVersion(lessonId, async (tx) => {
    const lesson = await tx.orm.public.Lesson.where({
      contentRunId: workflowRunId,
      contentStatus: "running",
      id: lessonId,
    })
      .select("id")
      .first();

    if (!lesson) {
      return null;
    }

    const prepared = await lockPreparedScreens(tx, { lessonId, screens });

    const claimed = await tx.orm.public.Lesson.where({
      contentRunId: workflowRunId,
      contentStatus: "running",
      id: lessonId,
    }).updateAndCount({ heldBackDrafts: [], spec: spec && toJson(spec), summary: toJson(summary) });

    if (claimed === 0) {
      throw new LessonPublicationLostError();
    }

    const version = await writeScreens(tx, { language, lessonId, screens: prepared });

    if (screens.some((screen) => screen.kind === "explanation")) {
      await owePublishedLessonFigures({ directGoalId, lessonId, planGoalId, tx });
    }

    if (version === 1) {
      await Promise.all(
        unmetCodeLanguages(screens).map((name) =>
          executeSql(
            sql`
            INSERT INTO code_language_demand AS demand (language, lessons) VALUES (${name}, 1)
            ON CONFLICT (language) DO UPDATE SET lessons = demand.lessons + 1`,
            tx,
          ),
        ),
      );
    }

    return version;
  });
}

/**
 * Stages the version that replaces `replaces`, which learners keep getting until
 * `publishStagedLessonVersion`. Returns null if the version or repair inputs changed.
 */
export async function stageLessonVersion({
  language,
  lessonId,
  repairBase,
  replaces,
  screens,
  summary,
}: {
  language: string;
  lessonId: string;
  repairBase?: string;
  replaces: number;
  screens: LessonScreenToSave[];
  summary: LessonMap;
}): Promise<number | null> {
  return publishVersion(lessonId, async (tx) => {
    const existing = await tx.orm.public.Step.where((row, tools) =>
      and(
        row.lesson.some((lesson) => lesson.contentStatus.eq("completed")),
        row.lessonId.eq(lessonId),
        isCurrentStep(row, tools),
      ),
    )
      .select("version")
      .first();

    if (existing?.version !== replaces) {
      return null;
    }

    const prepared = await lockPreparedScreens(tx, { lessonId, screens });

    const current = await lockCurrentLessonVersion(tx, lessonId);

    if (
      current !== replaces ||
      (repairBase !== undefined &&
        repairBase !== (await readLessonRepairBase({ lessonId, version: replaces }, tx)))
    ) {
      throw new LessonPublicationLostError();
    }

    await found(
      tx.orm.public.Lesson.where({ id: lessonId }).updateAll({ stagedSummary: toJson(summary) }),
    );

    return writeScreens(tx, { language, lessonId, screens: prepared, staged: true });
  });
}

/** Returns null when `version` is no longer staged, such as when a newer one replaced it. */
export async function publishStagedLessonVersion({
  lessonId,
  version,
}: {
  lessonId: string;
  version: number;
}): Promise<number | null> {
  const staged = { lessonId, retiredAt: null, staged: true, version };

  return publishVersion(lessonId, async (tx) => {
    await lockCurrentLessonVersion(tx, lessonId);

    const lesson = await tx.orm.public.Lesson.where({ id: lessonId })
      .select("language", "stagedSummary")
      .include("steps", (steps) =>
        steps
          .where(staged)
          .select("generatedAt", "id", "model", "promptVersion", "runId", "skillId", "stagedItem"),
      )
      .firstOrThrow();

    if (lesson.steps.length === 0) {
      return null;
    }

    const itemIds = await saveQuestionItems(tx, {
      language: lesson.language,
      lessonId,
      screens: lesson.steps.map((step) => ({
        provenance: step,
        question: parseScreenQuestion(step.stagedItem),
        skillId: step.skillId,
      })),
    });

    await tx.orm.public.Step.where(CURRENT_STEPS)
      .where({ lessonId })
      .updateAndCount({ retiredAt: new Date() });

    await Promise.all(
      lesson.steps.flatMap((step, index) => {
        const itemId = itemIds[index];

        return itemId
          ? [found(tx.orm.public.Step.where({ id: step.id }).updateAll({ itemId }))]
          : [];
      }),
    );

    await tx.orm.public.Step.where(staged).updateAndCount({ staged: false, stagedItem: null });
    await retireUnaskedQuestions(tx, (step) => step.lessonId.eq(lessonId));
    await reconcileLessonReviewFlags(tx, lessonId);

    await found(
      tx.orm.public.Lesson.where({ id: lessonId }).updateAll({
        stagedSummary: null,
        summary: lesson.stagedSummary,
      }),
    );

    return version;
  });
}
