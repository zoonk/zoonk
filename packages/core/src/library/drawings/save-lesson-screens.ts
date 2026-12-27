import "server-only";
import { type DrawnLesson } from "@zoonk/ai/tasks/drawn-lesson/drawn-lesson-schema";
import { type WrittenLesson } from "@zoonk/ai/tasks/lesson-writer/written-lesson-schema";
import { type LibraryProvenance } from "../_utils/library-rows";
import { getLessonDocuments, readLessonSources } from "../lessons/_utils/checked-version";
import { type LessonWritingInputs } from "../lessons/_utils/lesson-writing-inputs";
import { type LessonScreenToSave, saveLessonContent } from "../lessons/_utils/save-lesson-content";
import { type LessonCheckPlan } from "../lessons/write-lesson-content";
import { type DrawnScreenToSave } from "./to-drawn-screens";

type LessonWords = Pick<DrawnLesson, "ideas" | "opening">;

/** Who the lesson is written for and which run holds it. */
export type LessonToSave = {
  directGoalId?: string;
  lessonId: string;
  planGoalId?: string;
  workflowRunId: string;
};

/** The lesson's first skill, or the one its try and question are about when it has several. */
function toScreensToSave({
  inputs,
  provenance,
  screens,
}: {
  inputs: LessonWritingInputs;
  provenance: LibraryProvenance;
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
function toCitedLesson(screens: readonly DrawnScreenToSave[], lesson: LessonWords): WrittenLesson {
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

/** Saves a lesson's screens and its map, with its drawing when it has one. Null when its claim was lost. */
export async function saveLessonScreens({
  inputs,
  provenance,
  screens,
  words,
  ...lesson
}: LessonToSave &
  Pick<Parameters<typeof saveLessonContent>[0], "drawing" | "summary"> & {
    inputs: LessonWritingInputs;
    /** Of the call that wrote the words. */
    provenance: LibraryProvenance;
    screens: readonly DrawnScreenToSave[];
    words: LessonWords;
  }): Promise<LessonCheckPlan | null> {
  const version = await saveLessonContent({
    ...lesson,
    language: inputs.language,
    screens: toScreensToSave({ inputs, provenance, screens }),
  });

  return version === null
    ? null
    : {
        cite: getLessonDocuments(inputs).length > 0,
        lesson: toCitedLesson(screens, words),
        repairBase: null,
        review: false,
        version,
        writerModel: provenance.model,
        writerRunId: provenance.runId,
      };
}
