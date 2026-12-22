import "server-only";
import { type Mistake, type MistakePracticeRound, prisma } from "@zoonk/db";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { io } from "next/cache";
import { getRulesByMistake } from "../language/patterns/mistake-rules";
import { inLearnerScript } from "../language/reading-script/_utils/learner-script";
import { showStepOptions } from "../lesson-player/_utils/shown-step-options";
import { type ActivityAnswer } from "../library/activities/activity-answer-schema";
import { type TrueFalseLabels, getTrueFalseLabels } from "../library/exams/true-false-labels";
import { type ItemSetView } from "../library/items/item-set-view";
import { type SessionQuestion } from "../sessions/_utils/session-items";
import { getSession } from "../users/get-session";
import { readMistakeStructure } from "./_utils/mistake-scope";
import { getMistakeLanguage, mistakeLearnerText } from "./_utils/mistake-script";
import { practiceReturn } from "./_utils/practice-return";
import {
  openPracticeRound,
  readRoundProgress,
  roundPlace,
  roundSteps,
} from "./_utils/practice-round";
import { loadRunMistakes, resolveRunScope } from "./_utils/run-mistakes";
import { visibleMistakeWhere } from "./_utils/visible-mistake";
import {
  type MistakePlaceInput,
  type MistakePracticeInput,
  type MistakePracticeProgress,
} from "./contract";
import { findTeachingLessonIds, loadDrillLessons, toDrillView, toRuleDrill } from "./drill-lessons";
import { getPracticeTimeZone } from "./mistake-availability";
import { type DrillView, getDrillKind, getIdeasId } from "./mistake-drills";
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

  const [run, progress, answered, structure, returning] = await Promise.all([
    loadRunMistakes({ ...options, round }),
    readRoundProgress(round),
    answeredDrills(round),
    readMistakeStructure(scope.goal),
    input.resumePractice ? practiceReturn(round) : null,
  ]);

  let { mistakes, rules } = run;

  if (round && progress.length === 0 && mistakes.length === 0 && input.includeAllFormats) {
    round = null;
    ({ mistakes, rules } = await loadRunMistakes({ ...options, round }));
  }

  const selected = returning ? [returning.entry, ...mistakes] : mistakes;

  const ruleOf = getRulesByMistake(rules);

  const place = round && roundPlace(round);

  const lessons = await findTeachingLessonIds({
    skillIds: [...selected, ...(answered ?? [])].flatMap(({ skillId }) => skillId ?? []),
    userId,
  });

  const drillLessons = await loadDrillLessons([...lessons.values()]);

  const entries = selected.map(({ replay, ...mistake }) => {
    const rule = ruleOf.get(mistake.id);
    const kind = rule ? "reteach" : getDrillKind(mistake.cause);
    const showing = getMistakeShowing(mistake, replay);

    const drill = toDrillView({
      drill: {
        kind,
        lessonId:
          kind === "reteach" && mistake.skillId ? (lessons.get(mistake.skillId) ?? null) : null,
      },
      lessons: drillLessons,
    });

    return {
      cause: mistake.cause,
      drill: rule ? toRuleDrill({ drill, replay, rule }) : drill,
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

  const seen = getTaughtIds({
    answered: (answered ?? []).filter(({ id }) => !ruleOf.has(id)),
    lessons,
    round,
  });

  const practice = await Promise.all(
    entries.map((entry) => {
      const lesson = entry.drill.lesson;
      const ideasFirst = Boolean(lesson?.ideas.length && !seen.has(getIdeasId(lesson)));

      if (lesson) {
        seen.add(getIdeasId(lesson));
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

/** The ideas this run already showed, so each lesson's and each rule's come up once. */
function getTaughtIds({
  answered,
  lessons,
  round,
}: {
  answered: readonly Pick<Mistake, "cause" | "skillId">[];
  lessons: ReadonlyMap<string, string>;
  round: MistakePracticeRound | null;
}): Set<string> {
  const lessonIds = answered.flatMap(({ cause, skillId }) =>
    skillId && getDrillKind(cause) === "reteach" ? (lessons.get(skillId) ?? []) : [],
  );

  return new Set([...(round?.seenLessonIds ?? []), ...lessonIds]);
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
    select: { cause: true, id: true, skillId: true },
    where: { ...visibleMistakeWhere, id: { in: ids }, userId: round.userId },
  });
}
