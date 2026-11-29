import "server-only";
import {
  type PlannedActivityChange,
  planLessonActivities,
} from "@zoonk/ai/tasks/lesson-spec/activity-plan";
import { type LessonSpec } from "@zoonk/ai/tasks/lesson-spec/rules";
import { type StepKind, prisma } from "@zoonk/db";
import { describeActivityTemplates, listPlannerTemplates } from "../activities/writer-templates";
import { draftLanguageActivities } from "../language/add-language-activities";
import { readSavedStepMarks } from "../marks/step-marks";
import { getStepImageRequest } from "../media/_utils/step-image-request";
import { claimLessonActivitiesDraft } from "./_utils/lesson-activities-draft-claim";
import { readLessonRepairBase } from "./_utils/lesson-repair-base";
import {
  type LessonWritingInputs,
  loadPublishedLessonInputs,
  toWritingContext,
} from "./_utils/lesson-writing-inputs";
import { type ActivityFinding, keepChanges, reviewActivities } from "./_utils/review-activities";
import { ACTIVITY_SERVICE_TIER, writeCheckedActivities } from "./_utils/written-activities";
import { CURRENT_STEPS, readStagedLessonVersion } from "./lesson-versions";

type Analytics = Parameters<typeof planLessonActivities>[0]["analytics"];

type ScreenEntry =
  | { id: string }
  | {
      content: object;
      idea: number | null;
      kind: "activity";
      picture?: { alt: string; parts?: readonly string[]; prompt: string };
      skillId?: string;
    };

export type LessonActivitiesDraft =
  | { lessonId: string; status: "running" | "skipped"; reason: string }
  | {
      lessonId: string;
      status: "drafted";
      /** Each added activity: its screen number, from 1, and template. */
      added: { screen: number; template: string }[];
      dropped: string[];
      /** What the check found on the lesson's other screens, which this fix leaves as they are. */
      findings: ActivityFinding[];
      /** Absent for a language lesson, which has no plan. */
      setPlan?: LessonSpec;
      setScreens: { screens: ScreenEntry[]; version: number };
      reason: string;
    };

async function findLesson(lessonId: string) {
  return prisma.lesson.findUnique({
    select: {
      contentStatus: true,
      ownerId: true,
      steps: {
        orderBy: { position: "asc" },
        select: { content: true, id: true, kind: true, marks: true, skillId: true, version: true },
        where: CURRENT_STEPS,
      },
      summary: true,
      targetLanguage: true,
      visibility: true,
    },
    where: { id: lessonId },
  });
}

const QUESTION_KINDS: ReadonlySet<StepKind> = new Set(["check", "typedAnswer"]);

type StoredLesson = NonNullable<Awaited<ReturnType<typeof findLesson>>>;
type StoredStep = StoredLesson["steps"][number];

async function findSkipReason(lessonId: string, lesson: StoredLesson | null) {
  if (!lesson || lesson.ownerId || lesson.visibility === "private") {
    return "Not a Library lesson.";
  }

  if (lesson.contentStatus !== "completed" || lesson.steps.length === 0) {
    return "Not written yet.";
  }

  return (await readStagedLessonVersion(lessonId))
    ? "A new version is waiting to replace it."
    : null;
}

function toFixScreens({
  kept,
  steps,
}: {
  kept: ReadonlyMap<number, object>;
  steps: readonly StoredStep[];
}): ScreenEntry[] {
  return steps.map((step, index) => {
    const content = kept.get(index);

    if (!content) {
      return { id: step.id };
    }

    // A new picture is drawn at proposal only when the screen asks for it.
    const image = getStepImageRequest({ content, kind: "activity" });

    return {
      content,
      idea: readSavedStepMarks(step.marks)?.ideaIndex ?? null,
      kind: "activity",
      ...(image
        ? {
            picture: {
              alt: image.alt,
              prompt: image.prompt,
              ...(image.parts ? { parts: image.parts } : {}),
            },
          }
        : {}),
      ...(step.skillId ? { skillId: step.skillId } : {}),
    };
  });
}

function describeReason(added: readonly { template: string }[]): string {
  const templates = [...new Set(added.map(({ template }) => template))].join(" and ");

  return `Lets the learner do the lesson's skill in ${templates}, as lessons written since activities became common do, keeping every other screen.`;
}

function skipped(lessonId: string, reason: string): LessonActivitiesDraft {
  return { lessonId, reason, status: "skipped" };
}

/**
 * For a Library lesson written before lessons practised a skill by doing it: the planner picks which
 * of its practice screens become the activity built for the skill, the writer writes only those,
 * core validates them and runs their programs, and the lesson check reviews the result. Returns the
 * `setPlan` and `setScreens` fix that adds them, keeping every other screen. A language lesson gets
 * the dialogue and pattern table it lacks instead. Nothing is saved: a staff person proposes the fix
 * and another approves it.
 */
export async function draftLessonActivities({
  analytics,
  lessonId,
}: {
  analytics?: Analytics;
  lessonId: string;
}): Promise<LessonActivitiesDraft> {
  const lesson = await findLesson(lessonId);
  const skip = await findSkipReason(lessonId, lesson);

  if (!lesson || skip) {
    return skipped(lessonId, skip ?? "Not a Library lesson.");
  }

  const base = await readLessonRepairBase({ lessonId, version: lesson.steps[0]?.version ?? 1 });

  if (!base) {
    return skipped(lessonId, "Not written yet.");
  }

  if (lesson.targetLanguage) {
    return claimLessonActivitiesDraft({
      base,
      draft: () => draftLanguageActivities({ analytics, lessonId }),
      lessonId,
    });
  }

  const inputs = await loadPublishedLessonInputs(lessonId);

  if (!inputs) {
    return skipped(lessonId, "Has no lesson plan, as a challenge lesson.");
  }

  if (inputs.spec.screens.length !== lesson.steps.length) {
    return skipped(lessonId, "Its screens no longer follow its plan one to one.");
  }

  return claimLessonActivitiesDraft({
    base,
    draft: () => writeDraft({ analytics, inputs, lesson, lessonId }),
    lessonId,
  });
}

async function writeDraft({
  analytics,
  inputs,
  lesson,
  lessonId,
}: {
  analytics?: Analytics;
  inputs: LessonWritingInputs;
  lesson: StoredLesson;
  lessonId: string;
}): Promise<LessonActivitiesDraft> {
  const { steps } = lesson;
  const screens = steps.map((step) => ({ content: step.content, kind: step.kind }));

  const plan = await planLessonActivities({
    activityTemplates: listPlannerTemplates(),
    analytics,
    chapterTitle: inputs.chapterTitle,
    courseTitle: inputs.courseTitle,
    exams: inputs.exams,
    language: inputs.language,
    level: inputs.level,
    screens,
    serviceTier: ACTIVITY_SERVICE_TIER,
    spec: inputs.spec,
  });

  // A staff fix may have reordered the live screens since the plan was written: only a live question
  // is replaced, never the explanation that took its place.
  const changes = plan.data.changes.filter(({ index }) =>
    QUESTION_KINDS.has(steps[index]?.kind ?? "summary"),
  );

  if (changes.length === 0) {
    return skipped(lessonId, "No practice screen fits an activity: its skills aren't done in one.");
  }

  const context = toWritingContext({
    ...inputs,
    activityTemplates: describeActivityTemplates(
      plan.data.spec.screens.flatMap((screen) => screen.activityTemplate ?? []),
    ),
    spec: plan.data.spec,
  });

  const activities = await writeCheckedActivities({
    analytics,
    context,
    indexes: changes.map(({ index }) => index),
    screens,
  });

  const valid = new Map(
    activities.flatMap(({ converted, index, problems }) =>
      problems.length === 0 && converted.ok ? [[index, converted.content] as const] : [],
    ),
  );

  const codeDropped = activities.flatMap(({ index, problems }) =>
    problems.length > 0 ? [`Screen ${index + 1} was left out: ${problems.join("; ")}`] : [],
  );

  if (valid.size === 0) {
    return skipped(lessonId, codeDropped.join(" "));
  }

  const writerModel = activities.find(({ index }) => valid.has(index))?.model ?? "";

  const review = await reviewActivities({
    analytics,
    context: {
      ...context,
      spec: keepChanges({
        kept: new Set(valid.keys()),
        original: inputs.spec,
        revised: plan.data.spec,
      }),
    },
    steps,
    summary: lesson.summary,
    valid,
    writerModel,
  });

  const { findings, kept } = review;
  const dropped = [...codeDropped, ...review.dropped];

  if (kept.size === 0) {
    return skipped(lessonId, dropped.join(" "));
  }

  const added = changes
    .filter(({ index }) => kept.has(index))
    .map(({ activityTemplate, index }: PlannedActivityChange) => ({
      screen: index + 1,
      template: activityTemplate,
    }));

  return {
    added,
    dropped,
    findings,
    lessonId,
    reason: describeReason(added),
    setPlan: keepChanges({
      kept: new Set(kept.keys()),
      original: inputs.spec,
      revised: plan.data.spec,
    }),
    setScreens: { screens: toFixScreens({ kept, steps }), version: steps[0]?.version ?? 1 },
    status: "drafted",
  };
}
