import "server-only";
import { type AiGenerationContext } from "@zoonk/ai/provenance/ai-generation-event";
import { type CallWait } from "@zoonk/ai/provider-options";
import { type IconNeed } from "@zoonk/ai/tasks/icons/icon-need";
import { tagLesson } from "@zoonk/ai/tasks/lesson-marks/lesson-marks";
import {
  type MarksScreen,
  type ScreenMarks,
} from "@zoonk/ai/tasks/lesson-marks/lesson-marks-schema";
import {
  type Filter,
  type Lesson,
  type TransactionClient,
  db,
  jsonAt,
  matching,
  tables,
} from "@zoonk/db";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { getLibraryLessonCacheTag } from "../../cache/tags";
import { PICTURE_WAIT_MS } from "../../lesson-player/picture-wait";
import {
  type SavedLessonMap,
  type SavedLessonMapIdea,
  readSavedLessonMap,
} from "../lessons/lesson-map";
import { toPreparedVersion } from "../lessons/lesson-versions";
import { type PrivateTo, toPrivateTo } from "../private-to";
import { giveIdeasCards } from "./idea-cards";
import {
  type SavedStepMarks,
  isTaggedScreen,
  parseMarkedScreen,
  readSavedStepMarks,
  toMarksScreen,
} from "./step-marks";

export type LessonIconRequest = { forIdea: boolean; need: IconNeed; usedFor: string };

/** `contentScope` is the lesson's, so its icon calls keep a private lesson's data protections. */
export type TaggedLesson = {
  contentScope: "personal" | "shared";
  readers: PrivateTo;
  requests: LessonIconRequest[];
};

type TaggedStep = { id: string; marks: SavedStepMarks | null; screen: MarksScreen };

async function findLessonToTag(lessonId: string) {
  const lesson = await db.query.lessons.findFirst({
    columns: {
      id: true,
      language: true,
      organizationId: true,
      ownerId: true,
      stage: true,
      stagedSummary: true,
      summary: true,
      targetLanguage: true,
      title: true,
      visibility: true,
    },
    where: { id: lessonId },
    with: {
      steps: {
        columns: { content: true, id: true, kind: true, marks: true, staged: true },
        orderBy: { position: "asc" },
        where: { retiredAt: { isNull: true } },
      },
    },
  });

  return lesson && { ...lesson, ...toPreparedVersion(lesson) };
}

type LessonToTag = NonNullable<Awaited<ReturnType<typeof findLessonToTag>>>;

function toTaggedSteps(lesson: LessonToTag): TaggedStep[] {
  return lesson.steps.flatMap((step) => {
    const screen = parseMarkedScreen(step);

    return screen && isTaggedScreen(screen)
      ? [{ id: step.id, marks: readSavedStepMarks(step.marks), screen: toMarksScreen(screen) }]
      : [];
  });
}

const MAX_USE_LENGTH = 240;

function describeScreen(screen: MarksScreen): string {
  return [screen.title, screen.text].filter(Boolean).join(": ").slice(0, MAX_USE_LENGTH);
}

export function describeIdeaUse({ text }: { text: string }): string {
  return `the lesson map's idea: ${text}`;
}

function collectRequests({
  ideas,
  steps,
}: {
  ideas: readonly SavedLessonMapIdea[];
  steps: readonly TaggedStep[];
}): LessonIconRequest[] {
  const uses: LessonIconRequest[] = [
    ...steps.flatMap(({ marks, screen }) =>
      marks?.iconPending && marks.iconNeed
        ? [{ forIdea: false, need: marks.iconNeed, usedFor: `a screen: ${describeScreen(screen)}` }]
        : [],
    ),
    ...ideas.flatMap((idea) =>
      idea.iconPending && idea.iconNeed
        ? [{ forIdea: true, need: idea.iconNeed, usedFor: describeIdeaUse(idea) }]
        : [],
    ),
  ];

  const byName = new Map<string, LessonIconRequest>();

  for (const use of uses) {
    const known = byName.get(use.need.name);

    byName.set(
      use.need.name,
      known
        ? {
            ...known,
            forIdea: known.forIdea || use.forIdea,
            usedFor: `${known.usedFor}; ${use.usedFor}`,
          }
        : use,
    );
  }

  return [...byName.values()];
}

function toSavedMarks(marks: ScreenMarks): SavedStepMarks {
  return {
    example: marks.example,
    iconId: null,
    iconNeed: marks.icon,
    iconPending: marks.icon !== null,
    ideaIndex: marks.ideaIndex,
    underline: marks.underline,
  };
}

/**
 * Saves the map of the version `toPreparedVersion` read, unless something rewrote it since `read`.
 * A staged map published meanwhile is saved where publishing moved it.
 */
export async function savePreparedMap(
  tx: TransactionClient,
  {
    lessonId,
    map,
    read,
    staged,
  }: { lessonId: string; map: SavedLessonMap; read: Lesson["summary"]; staged: boolean },
): Promise<void> {
  const current = {
    RAW: (row) => jsonAt(row.summary).eq(read),
    id: lessonId,
  } satisfies Filter<"lessons">;

  if (!staged) {
    await tx.update(tables.lessons).set({ summary: map }).where(matching.lessons(current));
    return;
  }

  await tx
    .update(tables.lessons)
    .set({ stagedSummary: map })
    .where(matching.lessons({ RAW: (row) => jsonAt(row.stagedSummary).eq(read), id: lessonId }));

  await tx
    .update(tables.lessons)
    .set({ summary: map })
    .where(matching.lessons({ ...current, stagedSummary: { isNull: true } }));
}

/** Writes only over untagged screens and the same map, so a lesson rewritten meanwhile keeps its own. */
async function saveMarks({
  lesson,
  map,
  steps,
}: {
  lesson: LessonToTag;
  map: SavedLessonMap | null;
  steps: readonly TaggedStep[];
}) {
  await db.transaction(async (tx) => {
    for (const step of steps) {
      // oxlint-disable-next-line no-await-in-loop -- A transaction has one connection.
      await tx
        .update(tables.steps)
        .set({ marks: step.marks ?? null })
        .where(matching.steps({ id: step.id, marks: { isNull: true } }));
    }

    if (map && lesson.summary !== null) {
      await savePreparedMap(tx, {
        lessonId: lesson.id,
        map,
        read: lesson.summary,
        staged: lesson.staged,
      });
    }
  });

  revalidateCourseContent([getLibraryLessonCacheTag(lesson.id)]);
}

function withIdeaMarks({
  ideas,
  map,
}: {
  ideas: readonly { about: string | null; icon: IconNeed | null }[];
  map: SavedLessonMap | null;
}): SavedLessonMap | null {
  return (
    map && {
      ...map,
      ideas: map.ideas.map((idea, index) => {
        const { about, icon } = ideas[index] ?? { about: null, icon: null };

        return {
          ...idea,
          ...(about ? { about } : {}),
          ...(icon ? { iconNeed: icon, iconPending: true } : {}),
        };
      }),
    }
  );
}

const TEACHING_SCREENS: ReadonlySet<MarksScreen["kind"]> = new Set([
  "explanation",
  "workedExample",
]);

function withIdeaCards({ map, steps }: { map: SavedLessonMap | null; steps: TaggedStep[] }) {
  if (!map) {
    return { map, steps };
  }

  const { ideaIndexes, ideas } = giveIdeasCards({
    cards: steps.map(({ marks, screen }) => ({
      ideaIndex: marks?.ideaIndex ?? null,
      isTeaching: TEACHING_SCREENS.has(screen.kind),
    })),
    ideas: map.ideas,
  });

  return {
    map: { ...map, ideas },
    steps: steps.map((step, index) => ({
      ...step,
      marks: step.marks && { ...step.marks, ideaIndex: ideaIndexes[index] ?? null },
    })),
  };
}

/**
 * Internal workflow bridge: tags a written lesson's screens and map once, then returns the icons
 * it still waits for. A lesson already tagged returns those without a model call.
 */
export async function tagLessonMarks({
  analytics,
  lessonId,
  wait,
}: {
  analytics?: AiGenerationContext;
  lessonId: string;
  wait?: CallWait;
}): Promise<TaggedLesson | null> {
  const lesson = await findLessonToTag(lessonId);

  if (!lesson || lesson.targetLanguage) {
    return null;
  }

  const contentScope = lesson.visibility === "private" ? "personal" : "shared";
  const readers = toPrivateTo(lesson);
  const steps = toTaggedSteps(lesson);
  const map = readSavedLessonMap(lesson.summary);

  if (steps.every((step) => step.marks)) {
    return { contentScope, readers, requests: collectRequests({ ideas: map?.ideas ?? [], steps }) };
  }

  const { data } = await tagLesson({
    analytics: { ...analytics, contentScope },
    ideas: (map?.ideas ?? []).map((idea) => ({ label: idea.label ?? null, text: idea.text })),
    language: lesson.language,
    lessonTitle: lesson.title,
    screens: steps.map((step) => step.screen),
    wait,
  });

  const tagged = steps.map((step, index) => {
    const marks = data.screens[index];
    return { ...step, marks: marks ? toSavedMarks(marks) : null };
  });

  const markedMap = withIdeaMarks({ ideas: data.ideas, map });
  const marked = { map: markedMap, steps: tagged };
  const { map: finalMap, steps: finalSteps } = lesson.stage ? withIdeaCards(marked) : marked;

  await saveMarks({ lesson, map: finalMap, steps: finalSteps });

  return {
    contentScope,
    readers,
    requests: collectRequests({ ideas: finalMap?.ideas ?? [], steps: finalSteps }),
  };
}

/**
 * Internal workflow bridge. An icon still drawing after the picture wait counts as stuck, so a
 * drawing that never finished doesn't hold every lesson that links it.
 */
export async function readLessonMarking(
  lessonId: string,
): Promise<{ drawingIcons: boolean; tagged: boolean }> {
  const lesson = await findLessonToTag(lessonId);

  if (!lesson) {
    return { drawingIcons: false, tagged: true };
  }

  const steps = toTaggedSteps(lesson);
  const ideas = readSavedLessonMap(lesson.summary)?.ideas ?? [];

  const iconIds = [
    ...steps.flatMap(({ marks }) => (marks?.iconId ? [marks.iconId] : [])),
    ...ideas.flatMap(({ iconId }) => (iconId ? [iconId] : [])),
  ];

  const drawing =
    iconIds.length === 0
      ? 0
      : await db.$count(
          tables.lessonIcons,
          matching.lessonIcons({
            createdAt: { gt: new Date(Date.now() - PICTURE_WAIT_MS) },
            id: { in: [...iconIds] },
            status: "running",
          }),
        );

  return { drawingIcons: drawing > 0, tagged: steps.every((step) => step.marks) };
}
