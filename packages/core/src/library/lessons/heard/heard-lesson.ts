import "server-only";
import { type LessonCurriculum, type PartVerdict } from "@zoonk/ai/tasks/_utils/lesson-curriculum";
import {
  type LessonScreen,
  type LessonSpec,
  type LessonSpecSkill,
  estimateLessonMinutes,
} from "@zoonk/ai/tasks/lesson-spec/lesson-spec-rules";
import { type HeardLessonContext } from "@zoonk/ai/tasks/schools/format-heard-lesson";
import { findHeardLessonProblems } from "@zoonk/ai/tasks/schools/heard-lesson-checks";
import {
  type HeardLesson,
  type HeardOption,
  type HeardScreen,
} from "@zoonk/ai/tasks/schools/heard-lesson-schema";
import { reviewHeardLesson } from "@zoonk/ai/tasks/schools/review-heard-lesson";
import { writeHeardLesson } from "@zoonk/ai/tasks/schools/write-heard-lesson";
import { asc, db, matching, tables } from "@zoonk/db";
import { getOptionId, shuffleAnswerOptions } from "../../_utils/answer-options";
import { type LibraryProvenance } from "../../_utils/library-rows";
import { loadLessonSpecInputs } from "../../curriculum/lesson-spec-inputs";
import { type ContentAnalytics, toContentAnalytics } from "../../generation/content-analytics";
import { holdBackLessonDraft } from "../../generation/hold-back-lesson";
import { toCounted } from "../../icons/icon-pictures";
import { type SourceVersion, toSourceVersions } from "../../sources/content-review-flags";
import { formatMaterialPages } from "../../sources/material-pages";
import { parseStepContent } from "../../steps/contract/step-contract";
import { loadLessonDocuments } from "../_utils/lesson-sources";
import { type LessonScreenToSave, saveLessonContent } from "../_utils/save-lesson-content";

export type HeardLessonInput = {
  analytics?: ContentAnalytics;
  curriculum?: LessonCurriculum;
  lessonId: string;
  workflowRunId: string;
};

export type HeardFinding = { problem: string; screen: number | null; stops: boolean };

export type HeardDraft = { lesson: HeardLesson; provenance: LibraryProvenance };

export type HeardReading = { findings: HeardFinding[]; verdicts: PartVerdict[] };

type Skill = { description: string; id: string; name: string };

type Loaded = {
  analytics: ReturnType<typeof toContentAnalytics>;
  context: HeardLessonContext & { language: string };
  skills: Skill[];
  sources: SourceVersion[];
};

/** Everything it's written from and read against, the same for every call about it. */
async function loadInputs({
  analytics,
  curriculum,
  lessonId,
  workflowRunId,
}: HeardLessonInput): Promise<Loaded> {
  const [inputs, links] = await Promise.all([
    loadLessonSpecInputs(lessonId),
    db.query.lessonSkills.findMany({
      columns: {},
      orderBy: (link) => [asc(link.createdAt), asc(link.skillId)],
      where: { lessonId },
      with: { skill: { columns: { description: true, id: true, name: true } } },
    }),
  ]);

  if (!inputs || links.length === 0) {
    throw new Error("The lesson to write is gone, or teaches no skill");
  }

  const { prompt, scope } = inputs;
  const skills = links.map(({ skill }) => skill);

  const { material } = await loadLessonDocuments({
    chapterId: inputs.homeChapterId,
    courseId: null,
    lessonId,
    query: [prompt.lessonTitle, prompt.lessonDescription, ...skills.map(({ name }) => name)].join(
      " ",
    ),
  });

  return {
    analytics: toContentAnalytics({ analytics, scope, workflowRunId }),
    context: {
      canDo: prompt.lessonCanDo ?? null,
      chapterLessons: prompt.chapterLessons,
      country: prompt.country,
      curriculum,
      description: prompt.lessonDescription,
      language: prompt.language,
      material: material.length > 0 ? formatMaterialPages(material) : undefined,
      skills: skills.map(({ name }) => name),
      title: prompt.lessonTitle,
    },
    skills,
    sources: toSourceVersions(material),
  };
}

function toLine({ problem, screen }: HeardFinding): string {
  return screen === null ? problem : `Screen ${screen + 1}: ${problem}`;
}

/** Internal workflow bridge: one model call. With `previous`, it puts right what its readers found. */
export async function draftHeardLesson({
  findings = [],
  previous,
  ...input
}: HeardLessonInput & { findings?: HeardFinding[]; previous?: HeardDraft }): Promise<HeardDraft> {
  const { analytics, context } = await loadInputs(input);

  const { data, provenance } = await writeHeardLesson({
    ...context,
    analytics,
    fix: previous && {
      draft: previous.lesson,
      problems: findings.map((finding) => toLine(finding)),
    },
  });

  const { generatedAt, model, promptVersion, runId } = provenance;
  return { lesson: data, provenance: { generatedAt, model, promptVersion, runId } };
}

/**
 * Internal workflow bridge: what code finds first, and only a lesson with nothing of that is read, in one model
 * call, by somebody who does it as a child would.
 */
export async function judgeHeardLesson({
  draft: { lesson },
  earlier,
  ...input
}: HeardLessonInput & { draft: HeardDraft; earlier?: HeardFinding[] }): Promise<HeardReading> {
  const { analytics, context } = await loadInputs(input);
  const parts = context.curriculum?.parts ?? [];

  const found = findHeardLessonProblems({
    lesson,
    partCount: parts.length,
    skillCount: context.skills.length,
  });

  if (found.some(({ stops }) => stops)) {
    return { findings: found, verdicts: [] };
  }

  const { data, provenance } = await reviewHeardLesson({
    ...context,
    analytics,
    earlier: earlier?.map((finding) => toLine(finding)),
    lesson,
  });

  // A part the reader said nothing about has no proof, so it counts as not taught.
  const verdicts = parts.map((_, part) => ({
    isTaught: data.verdicts.some((verdict) => verdict.part === part + 1 && verdict.isTaught),
    model: provenance.model,
    part,
  }));

  return {
    findings: [
      ...found,
      ...verdicts
        .filter(({ isTaught }) => !isTaught)
        .map(({ part }) => ({
          problem: `A child who does the lesson doesn't learn "${parts[part]?.asks}". Show it on a screen, and ask for it on another.`,
          screen: null,
          stops: true,
        })),
      ...data.problems.map(({ fix, problem, quote, screen, stops }) => ({
        problem: `"${quote}": ${problem} Fix: ${fix}`,
        screen: lesson.screens[screen - 1] ? screen - 1 : null,
        stops,
      })),
    ],
    verdicts,
  };
}

function toPicture({ alt, counted, prompt }: HeardOption["picture"]) {
  return {
    alt: alt.trim(),
    ...(counted && { counted: toCounted(counted) }),
    prompt: prompt.trim(),
  };
}

/** A screen as the player reads it. */
export function toHeardContent(screen: HeardScreen) {
  const says = screen.says.trim();
  const words = screen.words?.trim();
  const heard = words ? { words } : {};

  if (screen.kind === "see") {
    return parseStepContent("explanation", { heard, image: toPicture(screen.picture), text: says });
  }

  return parseStepContent("check", {
    basis: null,
    heard,
    ...(screen.picture ? { image: toPicture(screen.picture) } : {}),
    options: shuffleAnswerOptions(
      screen.options.map(({ feedback, isRight, picture, says: name }) => ({
        isCorrect: isRight,
        picture: toPicture(picture),
        reason: feedback.trim(),
        text: name.trim(),
      })),
    ).map((option, index) => ({ ...option, id: getOptionId(index) })),
    question: says,
  });
}

function toSpecScreen(screen: HeardScreen): LessonScreen {
  return {
    activityTemplate: null,
    brief: screen.says,
    kind: screen.kind === "see" ? "explanation" : "check",
    skills: [screen.skill - 1],
    visual: screen.picture?.prompt ?? null,
    visualKind: screen.picture ? "picture" : "none",
  };
}

function listScreensOf({
  kind,
  part,
  screens,
}: {
  kind: HeardScreen["kind"];
  part: number;
  screens: readonly HeardScreen[];
}): number[] {
  return screens.flatMap((screen, index) =>
    screen.kind === kind && screen.parts.includes(part + 1) ? [index] : [],
  );
}

function toSpec({
  context: { canDo, curriculum, description, title },
  screens,
  skills,
  verdicts,
}: Pick<Loaded, "context" | "skills"> & {
  screens: readonly HeardScreen[];
  verdicts: PartVerdict[];
}): LessonSpec {
  const planned = screens.map((screen) => toSpecScreen(screen));

  return {
    canDo: canDo ?? title,
    ...(curriculum && {
      curriculum: {
        ...curriculum,
        coverage: curriculum.parts.map((_, part) => ({
          part,
          practicedOn: listScreensOf({ kind: "pick", part, screens }),
          taughtOn: listScreensOf({ kind: "see", part, screens }),
        })),
        verdicts,
      },
    }),
    description,
    estimatedMinutes: estimateLessonMinutes(planned.map(({ kind }) => kind)),
    screens: planned,
    skills: skills.map(({ description: idea, name }): LessonSpecSkill => ({
      description: idea ?? name,
      example: "",
      hard: false,
      name,
      topic: name,
      useCase: "",
    })),
    title,
  };
}

/** Internal workflow bridge: the caller holds the lesson's content claim, and opens it once it's drawn and voiced. */
export async function saveHeardLesson({
  draft: { lesson, provenance },
  verdicts,
  ...input
}: HeardLessonInput & { draft: HeardDraft; verdicts: PartVerdict[] }): Promise<boolean> {
  const { lessonId, workflowRunId } = input;
  const { context, skills, sources } = await loadInputs(input);
  const { screens } = lesson;
  const spec = toSpec({ context, screens, skills, verdicts });

  await db
    .update(tables.lessons)
    .set({ estimatedMinutes: spec.estimatedMinutes, specStatus: "completed" })
    .where(
      matching.lessons({ contentRunId: workflowRunId, contentStatus: "running", id: lessonId }),
    );

  const version = await saveLessonContent({
    language: context.language,
    lessonId,
    screens: screens.map((screen): LessonScreenToSave => ({
      content: toHeardContent(screen),
      kind: screen.kind === "see" ? "explanation" : "check",
      mathItem: null,
      provenance: { ...provenance, sources },
      skillId: skills[screen.skill - 1]?.id ?? null,
    })),
    spec,
    summary: null,
    workflowRunId,
  });

  return version !== null;
}

/** Internal workflow bridge: what its readers couldn't let pass, so the next draft starts over. */
export async function holdBackHeardLesson({
  draft,
  findings,
  lessonId,
  workflowRunId,
}: HeardLessonInput & { draft: HeardDraft; findings: HeardFinding[] }): Promise<void> {
  await holdBackLessonDraft({
    lessonId,
    model: draft.provenance.model,
    problems: findings
      .filter(({ stops }) => stops)
      .map(({ problem, screen }) => ({ problem, screen })),
    workflowRunId,
  });
}
