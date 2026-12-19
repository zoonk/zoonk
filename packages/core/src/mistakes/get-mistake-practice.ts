import "server-only";
import { type Mistake, type MistakePracticeRound, prisma } from "@zoonk/db";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { io } from "next/cache";
import { inLearnerScript } from "../language/reading-script/_utils/learner-script";
import { showStepOptions } from "../lesson-player/_utils/shown-step-options";
import { type ActivityAnswer } from "../library/activities/activity-answer-schema";
import { type TrueFalseLabels, getTrueFalseLabels } from "../library/exams/true-false-labels";
import { type ItemSetView } from "../library/items/item-set-view";
import { type SessionQuestion } from "../sessions/_utils/session-items";
import { getUnservedMistakeIds, readBlockPayload } from "../sessions/block-payload";
import { QUESTION_CAP } from "../sessions/question-cap";
import { getSession } from "../users/get-session";
import { narrowToSkill, readMistakeStructure } from "./_utils/mistake-scope";
import { getMistakeLanguage, mistakeLearnerText } from "./_utils/mistake-script";
import { findPracticeMock } from "./_utils/mock-practice";
import { findPracticeBlock, loadPendingBlockMistakes } from "./_utils/practice-block";
import { loadPracticeEntries } from "./_utils/practice-entries";
import { practiceReturn } from "./_utils/practice-return";
import {
  openPracticeRound,
  readRoundProgress,
  roundPlace,
  roundSteps,
} from "./_utils/practice-round";
import { resolvePracticeScope } from "./_utils/practice-scope";
import { visibleMistakeWhere } from "./_utils/visible-mistake";
import {
  type MistakePlaceInput,
  type MistakePracticeInput,
  type MistakePracticeProgress,
} from "./contract";
import { findTeachingLessonIds, loadDrillLessons, toDrillView } from "./drill-lessons";
import { getPracticeTimeZone, listReadyMistakes } from "./mistake-availability";
import { type DrillView, getDrillKind, selectMistakesToPractice } from "./mistake-drills";
import { getMistakeShowing, toMistakeQuestion } from "./mistake-item";
import { type MistakeLessonReplay } from "./mistake-replay";
import { type MistakeSnapshot, toMistakeSnapshotView } from "./mistake-snapshot";
import { type MistakePracticeFeedback } from "./practice-feedback";

type MistakePracticeEntry = {
  draft?: NonNullable<MistakePlaceInput["draft"]>;
  submitted?: { answer: ActivityAnswer; feedback: MistakePracticeFeedback };
  cause: Mistake["cause"];
  drill: DrillView;
  ideasFirst: boolean;
  lesson: MistakeLessonReplay | null;
  mistakeId: string;
  /** The order this entry laid out its options in; an item answer sends it back. */
  showing: string;
  tutorAvailable: boolean;
  /** Stimulus sets must be displayed with their questions. */
  questions: (SessionQuestion & { set: ItemSetView | null })[];
  snapshot: MistakeSnapshot;
};

export type MistakePracticeResult =
  | {
      practice: MistakePracticeEntry[];
      progress: MistakePracticeProgress[];
      roundId: string;
      status: "ready";
      /** The words true-or-false statements are answered with: the goal's exam's, when scoped. */
      trueFalseLabels: TrueFalseLabels;
    }
  | { status: "notFound" }
  | { status: "unauthorized" };

export async function getMistakePractice(
  input: MistakePracticeInput,
): Promise<MistakePracticeResult> {
  const session = await getSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  const userId = session.user.id;
  const scope = await resolveRunScope(input, userId);

  if (!scope) {
    return { status: "notFound" };
  }

  await io();

  const timeZone = await getPracticeTimeZone({
    goal: scope.goal,
    timeZone: input.timeZone,
    userId,
  });

  const now = new Date();
  const localDate = getDateInTimeZone({ date: now, timeZone });
  let round = await openPracticeRound({ input, localDate, userId });

  const options = { input, now, scope, timeZone, userId };

  const [pending, progress, answered, structure, returning] = await Promise.all([
    loadRunMistakes({ ...options, round }),
    readRoundProgress(round),
    answeredDrills(round),
    readMistakeStructure(scope.goal),
    input.resumePractice ? practiceReturn(round) : null,
  ]);

  let selected = returning ? [returning.entry, ...pending] : pending;

  if (round && progress.length === 0 && pending.length === 0 && input.includeAllFormats) {
    round = null;
    selected = await loadRunMistakes({ ...options, round });
  }

  const place = round && roundPlace(round);

  const lessons = await findTeachingLessonIds({
    skillIds: [...selected, ...(answered ?? [])].flatMap(({ skillId }) => skillId ?? []),
    userId,
  });

  const drillLessons = await loadDrillLessons([...lessons.values()]);

  const entries = selected.map(({ replay, ...mistake }) => {
    const kind = getDrillKind(mistake.cause);
    const showing = getMistakeShowing(mistake, replay);

    return {
      cause: mistake.cause,
      drill: toDrillView({
        drill: {
          kind,
          lessonId:
            kind === "reteach" && mistake.skillId ? (lessons.get(mistake.skillId) ?? null) : null,
        },
        lessons: drillLessons,
      }),
      lesson:
        replay.kind === "lesson"
          ? {
              ...replay.lesson,
              step: showStepOptions({
                lesson: replay.lesson,
                seed: showing,
                step: replay.lesson.step,
              }),
            }
          : null,
      mistakeId: mistake.id,
      questions: replay.kind === "item" ? [toMistakeQuestion({ replay, showing })] : [],
      showing,
      snapshot: toMistakeSnapshotView(mistake.snapshot),
      tutorAvailable: replay.tutorAvailable,
    };
  });

  const seen = new Set(round?.seenLessonIds);

  for (const { cause, skillId } of answered ?? []) {
    const lessonId = skillId && getDrillKind(cause) === "reteach" && lessons.get(skillId);

    if (lessonId) {
      seen.add(lessonId);
    }
  }

  const practice = await Promise.all(
    entries.map((entry) => {
      const lesson = entry.drill.lesson;
      const ideasFirst = Boolean(lesson?.ideas.length && !seen.has(lesson.id));

      if (lesson) {
        seen.add(lesson.id);
      }

      return inLearnerScript(
        { ...entry, ideasFirst },
        {
          language: getMistakeLanguage({ goal: scope.goal, snapshot: entry.snapshot }),
          learnerText: mistakeLearnerText,
          userId,
        },
      );
    }),
  );

  return {
    practice: practice.map((entry) => {
      if (returning?.entry.id === entry.mistakeId) {
        return { ...entry, ideasFirst: false, submitted: returning.submitted };
      }

      if (
        place?.mistakeId === entry.mistakeId &&
        "draft" in place &&
        entry.lesson?.step.kind === "activity" &&
        entry.lesson.step.content.practice
      ) {
        return { ...entry, draft: place.draft, ideasFirst: false };
      }

      return entry;
    }),
    progress,
    roundId: round?.id ?? crypto.randomUUID(),
    status: "ready",
    trueFalseLabels: getTrueFalseLabels(structure),
  };
}

async function resolveRunScope(input: MistakePracticeInput, userId: string) {
  const { blockId, goalId, mockId, skillId } = input;

  if ((blockId && mockId) || ((blockId || mockId) && skillId)) {
    return null;
  }

  if (blockId) {
    const block = await findPracticeBlock({ blockId, userId });
    const goal = block?.session.goal ?? null;

    return block && (!goalId || goal?.id === goalId)
      ? { block, goal, mockId: undefined, skillIds: null }
      : null;
  }

  if (mockId) {
    const mock = await findPracticeMock({ mockId, userId });
    return mock && { block: null, goal: mock.goal, mockId, skillIds: null };
  }

  const scope = await resolvePracticeScope({ goalId });
  return scope && { ...scope, block: null, mockId: undefined };
}

async function loadRunMistakes({
  round,
  now,
  timeZone,
  input,
  scope,
  userId,
}: {
  input: MistakePracticeInput;
  now: Date;
  timeZone: string;
  round: MistakePracticeRound | null;
  scope: NonNullable<Awaited<ReturnType<typeof resolveRunScope>>>;
  userId: string;
}) {
  const { block, mockId } = scope;
  const { skillId } = input;

  const answered = new Set(round ? roundSteps(round).map((step) => step.mistakeId) : []);
  const pending = round?.mistakeIds.filter((id) => !answered.has(id));
  const skillIds = narrowToSkill({ scopeSkillIds: scope.skillIds, skillId });

  if (block) {
    const { mistakes, replays } = await loadPendingBlockMistakes({
      mistakeIds: ["completed", "skipped"].includes(block.block.status)
        ? []
        : (pending ?? getUnservedMistakeIds(readBlockPayload(block.block))),
      now,
      timeZone,
      userId,
    });

    return mistakes.flatMap((mistake) => {
      const replay = replays.get(mistake.id);
      return replay ? [{ ...mistake, replay }] : [];
    });
  }

  const entries = await loadPracticeEntries({
    includeAllFormats: input.includeAllFormats,
    mistakeIds: pending,
    mockId,
    skillIds,
    userId,
  });

  if (pending) {
    const byId = new Map(entries.map((entry) => [entry.id, entry]));
    return pending.flatMap((id) => byId.get(id) ?? []);
  }

  return orderPractice({
    localDate: getDateInTimeZone({ date: now, timeZone }),
    mistakes: entries,
    mockId,
    timeZone,
  });
}

function orderPractice<TEntry extends Mistake>({
  localDate,
  mistakes,
  mockId,
  timeZone,
}: {
  localDate: Date;
  mistakes: TEntry[];
  mockId?: string;
  timeZone: string;
}) {
  const earlier = listReadyMistakes({ localDate, mistakes, timeZone });
  const earlierIds = new Set(earlier.map((mistake) => mistake.id));
  const today = mistakes.filter((mistake) => !earlierIds.has(mistake.id));

  // A run holds ten questions at most; what's left stays in the notebook for the next run.
  if (mockId) {
    return [...earlier, ...today].slice(0, QUESTION_CAP);
  }

  const first = selectMistakesToPractice({ limit: QUESTION_CAP, mistakes: earlier });

  return [
    ...first,
    ...selectMistakesToPractice({ limit: QUESTION_CAP - first.length, mistakes: today }),
  ];
}

async function answeredDrills(round: MistakePracticeRound | null) {
  if (!round) {
    return null;
  }

  const ids = roundSteps(round).map(({ mistakeId }) => mistakeId);

  if (ids.length === 0) {
    return [];
  }

  return prisma.mistake.findMany({
    select: { cause: true, skillId: true },
    where: { ...visibleMistakeWhere, id: { in: ids }, userId: round.userId },
  });
}
