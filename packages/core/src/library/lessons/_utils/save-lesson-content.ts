import "server-only";
import { type LessonSpec } from "@zoonk/ai/tasks/lesson-spec/lesson-spec-rules";
import {
  type Filter,
  type StepKind,
  type TransactionClient,
  eq,
  foundRow,
  matching,
  sql,
  tables,
} from "@zoonk/db";
import { owePublishedLessonFigures } from "../../../lesson-questions/figures/claim-figures";
import { type LibraryProvenance } from "../../_utils/library-rows";
import { type DrawingToSave, saveDrawing } from "../../drawings/save-drawing";
import { type SavedStepMarks } from "../../marks/step-marks";
import {
  type SourceRead,
  reconcileLessonReviewFlags,
  saveStepSources,
} from "../../sources/content-review-flags";
import { toCheckQuestion } from "../../steps/_utils/check-question";
import { type ScreenMathItem } from "../../steps/written-screens";
import { type SavedLessonMap } from "../lesson-map";
import {
  CURRENT_STEPS,
  lockCurrentLessonVersion,
  retireUnaskedQuestions,
  startLessonVersion,
} from "../lesson-versions";
import { unmetCodeLanguages } from "./code-language-demand";
import { readLessonRepairBase } from "./lesson-repair-base";
import { lockPreparedScreens } from "./prepare-screens";
import { LessonPublicationLostError, publishVersion } from "./publish-version";
import { assertLessonSourcesReadable } from "./readable-sources";
import { parseScreenQuestion, saveQuestionItems, toScreenQuestion } from "./screen-question-item";
import { toStepData } from "./step-data";

export type ScreenProvenance = LibraryProvenance & { sources: readonly SourceRead[] };

export type LessonScreenToSave = {
  kind: StepKind;
  content: object;
  mathItem: ScreenMathItem | null;
  standsAlone?: boolean;
  /** Only for a screen written with its marks; the marks run finds the others'. */
  marks?: SavedStepMarks;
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
    sourceIds: screens.flatMap(({ provenance }) =>
      provenance.sources.map((source) => source.sourceId),
    ),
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

  const rows = screens.map((screen, position) => ({
    ...toStepData({
      content: screen.content,
      itemId: itemIds[position] ?? null,
      kind: screen.kind,
      mediaAssetId: screen.mediaAssetId ?? null,
      provenance: screen.provenance,
      skillId: screen.skillId,
    }),
    lessonId,
    marks: screen.marks,
    position,
    staged,
    stagedItem: staged ? (questions[position]?.question ?? undefined) : undefined,
    version,
  }));

  const steps =
    rows.length > 0
      ? await tx
          .insert(tables.steps)
          .values(rows)
          .returning({ id: tables.steps.id, position: tables.steps.position })
      : [];

  await saveStepSources(
    tx,
    steps.map((step) => ({ id: step.id, sources: screens[step.position]?.provenance.sources })),
  );

  await retireUnaskedQuestions(tx, { lessonId });

  if (!staged) {
    await reconcileLessonReviewFlags(tx, lessonId);
  }

  return version;
}

/**
 * Saves the screens under the run's claim, which stays running until the run reports the lesson
 * ready (`completeLessonContent`). Returns null when the claim was lost; otherwise the version.
 */
export async function saveLessonContent({
  directGoalId,
  drawing,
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
  drawing?: DrawingToSave;
  planGoalId?: string;
  screens: LessonScreenToSave[];
  spec?: LessonSpec;
  /** Null for a lesson nobody reads a map of. */
  summary: SavedLessonMap | null;
  workflowRunId: string;
}): Promise<number | null> {
  return publishVersion(lessonId, async (tx) => {
    const lesson = await tx.query.lessons.findFirst({
      columns: { id: true },
      where: { contentRunId: workflowRunId, contentStatus: "running", id: lessonId },
    });

    if (!lesson) {
      return null;
    }

    const prepared = await lockPreparedScreens(tx, { lessonId, screens });

    const claimed = await tx
      .update(tables.lessons)
      .set({ heldBackDrafts: [], spec, summary })
      .where(
        matching.lessons({ contentRunId: workflowRunId, contentStatus: "running", id: lessonId }),
      );

    if (!claimed.rowCount) {
      throw new LessonPublicationLostError();
    }

    if (drawing) {
      await saveDrawing(tx, { drawing, lessonId });
    }

    const version = await writeScreens(tx, { language, lessonId, screens: prepared });

    if (screens.some((screen) => screen.kind === "explanation")) {
      await owePublishedLessonFigures({ directGoalId, lessonId, planGoalId, tx });
    }

    if (version === 1) {
      await Promise.all(
        unmetCodeLanguages(screens).map((name) =>
          tx
            .insert(tables.codeLanguageDemands)
            .values({ language: name, lessons: 1 })
            .onConflictDoUpdate({
              set: { lessons: sql`${tables.codeLanguageDemands.lessons} + ${1}` },
              target: tables.codeLanguageDemands.language,
            }),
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
  summary: SavedLessonMap;
}): Promise<number | null> {
  return publishVersion(lessonId, async (tx) => {
    const existing = await tx.query.steps.findFirst({
      columns: { version: true },
      where: { lesson: { contentStatus: "completed" }, lessonId, ...CURRENT_STEPS },
    });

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

    foundRow(
      await tx
        .update(tables.lessons)
        .set({ stagedSummary: summary })
        .where(eq(tables.lessons.id, lessonId))
        .returning({ id: tables.lessons.id }),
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
  const staged = {
    lessonId,
    retiredAt: { isNull: true },
    staged: true,
    version,
  } satisfies Filter<"steps">;

  return publishVersion(lessonId, async (tx) => {
    await lockCurrentLessonVersion(tx, lessonId);

    const lesson = foundRow(
      await tx.query.lessons.findFirst({
        columns: { language: true, stagedSummary: true },
        where: { id: lessonId },
        with: {
          steps: {
            columns: {
              generatedAt: true,
              id: true,
              model: true,
              promptVersion: true,
              runId: true,
              skillId: true,
              stagedItem: true,
            },
            where: staged,
          },
        },
      }),
    );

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

    await tx
      .update(tables.steps)
      .set({ retiredAt: new Date() })
      .where(matching.steps({ lessonId, ...CURRENT_STEPS }));

    await Promise.all(
      lesson.steps.flatMap((step, index) => {
        const itemId = itemIds[index];

        return itemId
          ? [
              tx
                .update(tables.steps)
                .set({ itemId })
                .where(eq(tables.steps.id, step.id))
                .returning({ id: tables.steps.id })
                .then(foundRow),
            ]
          : [];
      }),
    );

    await tx
      .update(tables.steps)
      .set({ staged: false, stagedItem: null })
      .where(matching.steps(staged));

    await retireUnaskedQuestions(tx, { lessonId });
    await reconcileLessonReviewFlags(tx, lessonId);

    foundRow(
      await tx
        .update(tables.lessons)
        .set({ stagedSummary: null, summary: lesson.stagedSummary ?? null })
        .where(eq(tables.lessons.id, lessonId))
        .returning({ id: tables.lessons.id }),
    );

    return version;
  });
}
