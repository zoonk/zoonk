import { createStepStream } from "@/workflows/_shared/stream-status";
import {
  type CallWait,
  type ServedSpeed,
  type ServiceTier,
  chooseServiceTier,
} from "@zoonk/ai/provider-options";
import {
  type ContentAnalytics,
  toContentAnalytics,
} from "@zoonk/core/library/generation/content-analytics";
import {
  canRedraftLesson,
  getLessonGenerationState,
  isLessonSavedByRun,
} from "@zoonk/core/library/generation/lesson-generation-state";
import {
  type WrittenReadingLesson,
  writeReadingLesson,
} from "@zoonk/core/library/language/reading/write-reading-lesson";
import {
  type LanguageLessonDraft,
  writeLanguageLessonDraft,
} from "@zoonk/core/library/language/write-language-lesson-content";
import { type ImageScope } from "@zoonk/core/library/lessons/image-scope";
import { loadLessonReuse } from "@zoonk/core/library/lessons/lesson-reuse";
import {
  type LessonWriteTarget,
  getLessonWriteTarget,
} from "@zoonk/core/library/lessons/lesson-write-target";
import { getLessonWriterSpeed } from "@zoonk/core/library/lessons/lesson-writer-speed";
import {
  type LessonCheckPlan,
  type LessonDraftState,
  type LessonDraftToFix,
  checkLessonContent,
  fixLessonContent,
  writeLessonContent,
} from "@zoonk/core/library/lessons/write-lesson-content";
import { type LessonStreamStep } from "./lesson-progress-step";

export type LessonWriteOutcome =
  | {
      check: LessonCheckPlan | null;
      imageScope: ImageScope;
      /** For children who don't read yet, so it opens only with its pictures and its voice. */
      isHeard?: boolean;
      isLanguage: boolean;
      /** Its screens and its map were saved with their ideas and icons, so only pictures are left. */
      isMarked?: true;
      status: "published";
    }
  | { redraft: boolean; status: "heldBack" }
  | { status: "notWritten" };

export type LanguageDraftStage = {
  analytics: ReturnType<typeof toContentAnalytics>;
  draft: LanguageLessonDraft;
  serviceTier: ServiceTier | undefined;
  speed: ServedSpeed | undefined;
  status: "languageDrafted";
};

export type ReadingDraftStage = {
  analytics: ReturnType<typeof toContentAnalytics>;
  status: "readingDrafted";
  written: WrittenReadingLesson;
};

type WriteResult =
  | Exclude<LessonWriteOutcome, { status: "heldBack" }>
  | { status: "heldBack" }
  | ReadingDraftStage
  | { draft: LessonDraftState; imageScope: ImageScope; status: "drafted" }
  | LanguageDraftStage;
export type LessonWriteStage =
  | LessonWriteOutcome
  | Extract<WriteResult, { status: "drafted" | "languageDrafted" | "readingDrafted" }>;

export type WriteInput = {
  planGoalId?: string;
  analytics?: ContentAnalytics;
  forExam?: boolean;
  lessonId: string;
  wait?: CallWait;
  workflowRunId: string;
};

function getPublishedImageScope(lesson: LessonWriteTarget): ImageScope {
  return lesson.writer === "lesson" ? lesson.imageScope : null;
}

function toOutcome(status: string): WriteResult {
  return status === "heldBack" ? { status: "heldBack" } : { status: "notWritten" };
}

async function write({
  input,
  lesson,
}: {
  input: WriteInput;
  lesson: LessonWriteTarget;
}): Promise<WriteResult> {
  const analytics = toContentAnalytics({ ...input, scope: lesson });
  const serviceTier = chooseServiceTier({ wait: input.wait ?? "soon" });

  if (lesson.writer === "reading") {
    const { lessonId, workflowRunId } = input;
    const result = await writeReadingLesson({ analytics, lessonId, serviceTier, workflowRunId });

    return result.status === "written"
      ? { analytics, status: "readingDrafted", written: result }
      : toOutcome(result.status);
  }

  const speed = await getLessonWriterSpeed({
    goalId: input.analytics?.goalId,
    lessonId: input.lessonId,
  });

  if (lesson.writer === "language") {
    const result = await writeLanguageLessonDraft({
      analytics,
      lessonId: input.lessonId,
      serviceTier,
      speed,
      workflowRunId: input.workflowRunId,
    });

    return result.status === "drafted"
      ? { analytics, draft: result.draft, serviceTier, speed, status: "languageDrafted" }
      : toOutcome(result.status);
  }

  const reuse = await loadLessonReuse({ forExam: input.forExam, lessonId: input.lessonId });
  const result = await writeLessonContent({ ...input, analytics, reuse, serviceTier, speed });

  if (result.status === "drafted") {
    return { ...result, imageScope: lesson.imageScope };
  }

  return toOutcome(result.status);
}

export async function writeLessonContentStep(input: WriteInput): Promise<LessonWriteStage> {
  "use step";

  const lesson = await getLessonWriteTarget(input.lessonId);

  if (!lesson) {
    return { status: "notWritten" };
  }

  // The runtime runs a step's body again when its result was lost after the body ended, so a lesson
  // this run already saved isn't written again.
  if (await isLessonSavedByRun(input)) {
    return {
      check: null,
      imageScope: getPublishedImageScope(lesson),
      isLanguage: lesson.writer === "language",
      status: "published",
    };
  }

  await using stream = createStepStream<LessonStreamStep>();
  await stream.status({ entityId: input.lessonId, status: "started", step: "writeLesson" });

  const written = await write({ input, lesson });

  if (written.status !== "heldBack") {
    return written;
  }

  return {
    redraft: canRedraftLesson(await getLessonGenerationState(input.lessonId)),
    status: "heldBack",
  };
}

export async function fixLessonContentStep(draft: LessonDraftToFix): Promise<LessonDraftState> {
  "use step";
  return fixLessonContent(draft);
}

export async function checkLessonContentStep({
  draft,
  imageScope,
  input,
}: {
  draft: LessonDraftState;
  imageScope: ImageScope;
  input: WriteInput;
}): Promise<LessonWriteOutcome | LessonDraftToFix> {
  "use step";

  if (await isLessonSavedByRun(input)) {
    return { check: null, imageScope, isLanguage: false, status: "published" };
  }

  const checked = await checkLessonContent({ ...input, draft });

  if (checked.status === "needsFix") {
    return checked;
  }

  if (checked.status === "published") {
    await using stream = createStepStream<LessonStreamStep>();
    await stream.status({ entityId: input.lessonId, status: "completed", step: "writeLesson" });
    return { check: checked.check, imageScope, isLanguage: false, status: "published" };
  }

  return checked.status === "heldBack"
    ? {
        redraft: canRedraftLesson(await getLessonGenerationState(input.lessonId)),
        status: "heldBack",
      }
    : { status: "notWritten" };
}
