import "server-only";
import { type ServiceTier } from "@zoonk/ai/provider-options";
import { type DrawingParts } from "@zoonk/ai/tasks/drawn-lesson/crop-endings";
import { type DrawnLesson } from "@zoonk/ai/tasks/drawn-lesson/drawn-lesson-schema";
import { type IconNeed } from "@zoonk/ai/tasks/icons/icon-need";
import { type WrittenLesson } from "@zoonk/ai/tasks/lesson-writer/written-lesson-schema";
import {
  type LessonAnalytics,
  getLessonDocuments,
  readLessonSources,
} from "../lessons/_utils/checked-version";
import {
  type LessonWritingInputs,
  loadLessonWritingInputs,
  toWritingContext,
} from "../lessons/_utils/lesson-writing-inputs";
import { type LessonScreenToSave, saveLessonContent } from "../lessons/_utils/save-lesson-content";
import { type LessonCheckPlan } from "../lessons/write-lesson-content";
import { assembleDrawnLesson, namedPictures, screenPictures } from "./assemble-drawn-lesson";
import { statesOf } from "./check-drawn-lesson";
import { findPictures, toPictureNeeds } from "./drawing-pictures";
import { type MadeDrawing } from "./make-drawing";
import { type WritingRun, type WrittenWords } from "./make-drawn-lesson";
import { withStage } from "./page/open-stage";
import { recordDrawing } from "./program/record-drawing";
import { type DrawnScreenToSave } from "./to-drawn-screens";

/** Internal workflow bridge: what a drawn lesson is made from. Null for a lesson that isn't one. */
export async function loadDrawnRun({
  analytics,
  lessonId,
  serviceTier,
  workflowRunId,
}: {
  analytics?: LessonAnalytics;
  lessonId: string;
  serviceTier?: ServiceTier;
  workflowRunId: string;
}): Promise<WritingRun | null> {
  const state = await loadLessonWritingInputs({ lessonId, workflowRunId });
  const drawn = state.status === "ready" ? state.inputs.spec.drawn : undefined;

  if (state.status !== "ready" || !drawn) {
    return null;
  }

  const { inputs } = state;
  const { chapterLessons, country, courseTitle, exams, language, level, ownerId, spec } = inputs;
  const { material, sources, usedSituations } = toWritingContext(inputs);

  return {
    analytics: { contentScope: "shared", traceId: workflowRunId, ...analytics },
    brief: {
      chapterLessons,
      country,
      courseTitle,
      exams,
      ...drawn,
      language,
      level,
      ownPictures: ownerId === null,
      title: spec.title,
      writtenAnswers: inputs.shortAnswers,
    },
    libraryInput: ownerId === null,
    serviceTier,
    ...(material && { material }),
    ...(sources && { sources }),
    ...(usedSituations && { usedSituations: [...usedSituations] }),
  };
}

/** Internal workflow bridge: every picture the lesson names, for its run to draw what's missing. */
export async function listLessonPictures({
  drawing: { program },
  lesson,
}: {
  drawing: MadeDrawing;
  lesson: DrawnLesson;
}): Promise<IconNeed[]> {
  const { icons, wanted } = await recordDrawing(program);
  return toPictureNeeds({ names: [...icons, ...screenPictures(lesson)], wanted });
}

/** The lesson's first skill, or the one its try and question are about when it has several. */
function toScreensToSave({
  inputs,
  provenance,
  screens,
}: {
  inputs: LessonWritingInputs;
  provenance: WrittenWords["provenance"];
  screens: readonly DrawnScreenToSave[];
}): LessonScreenToSave[] {
  const sources = readLessonSources(inputs);
  const skillId = inputs.skillIds.find(Boolean) ?? null;

  return screens.map(({ content, ideaIndex, kind }) => ({
    content,
    kind,
    ...(ideaIndex !== null && {
      marks: { example: null, iconId: null, iconPending: false, ideaIndex, underline: null },
    }),
    mathItem: null,
    provenance: { ...provenance, sources },
    skillId,
  }));
}

/** The screens as the citation run reads them, which asks only what each one says. */
function toCitedLesson(screens: readonly DrawnScreenToSave[], lesson: DrawnLesson): WrittenLesson {
  return {
    screens: screens.map((screen) =>
      screen.kind === "explanation"
        ? {
            everydayExample: null,
            explore: null,
            image: null,
            kind: "explanation",
            text: screen.content.text,
            title: screen.content.title ?? "",
            visual: null,
          }
        : {
            image: null,
            kind: "hookText",
            text: screen.kind === "hook" ? lesson.opening.text : "",
            visual: null,
          },
    ),
    summary: { ideas: lesson.ideas.map(({ label, text }) => ({ label, text })), shape: "hub" },
  };
}

/** Internal workflow bridge: packs the drawing and saves the lesson. Null when its claim was lost. */
export async function saveDrawnLesson({
  crops,
  directGoalId,
  drawing: { program, provenance },
  lesson,
  lessonId,
  planGoalId,
  words,
  workflowRunId,
}: {
  directGoalId?: string;
  drawing: MadeDrawing;
  lesson: DrawnLesson;
  lessonId: string;
  crops: DrawingParts | null;
  planGoalId?: string;
  words: WrittenWords;
  workflowRunId: string;
}): Promise<LessonCheckPlan | null> {
  const [state, recorded] = await Promise.all([
    loadLessonWritingInputs({ lessonId, workflowRunId }),
    recordDrawing(program, statesOf(lesson)),
  ]);

  if (state.status !== "ready") {
    return null;
  }

  const { inputs } = state;
  const { ids: icons, load } = await findPictures(namedPictures({ lesson, recorded }));

  const { drawing, screens, summary } = await withStage(load, (stage) =>
    assembleDrawnLesson({ icons, lesson, parts: crops, program, recorded, stage }),
  );

  const version = await saveLessonContent({
    directGoalId,
    drawing: { ...drawing, provenance },
    language: inputs.language,
    lessonId,
    planGoalId,
    screens: toScreensToSave({ inputs, provenance: words.provenance, screens }),
    summary,
    workflowRunId,
  });

  return version === null
    ? null
    : {
        cite: getLessonDocuments(inputs).length > 0,
        lesson: toCitedLesson(screens, lesson),
        repairBase: null,
        review: false,
        version,
        writerModel: words.provenance.model,
        writerRunId: words.provenance.runId,
      };
}
