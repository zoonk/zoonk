import "server-only";
import { type Goal, prisma } from "@zoonk/db";
import { readGoalDetails } from "../../language/_utils/language-goal";
import { readLanguageFocus } from "../../language/aims/language-focus";
import { findPlayableStepRows } from "../../lesson-player/_utils/lesson-rows";
import { openVisibleMistakeWhere } from "../../mistakes/_utils/visible-mistake";
import { loadLessonReplays } from "../../mistakes/mistake-replay";
import { type PlanSettings } from "../../plans/planner/plan-state";
import { type SayItLesson, readBlockPayload, readSayItLesson } from "../block-payload";
import { type SayItCandidate, type SayItWork } from "./say-it-blocks";

/** Enough to survive the day's dedupe and the review's skill match without loading every screen. */
const MAX_CANDIDATES = 6;

/** The learner's latest answers on lesson speaking screens; older ones say nothing more. */
const SAID_LOOKBACK = 500;

type Said = { answeredAt: Date; isCorrect: boolean; sentenceId: string | null; skillId: string };

type RankedSaid = Said & { source: SayItCandidate["source"]; stepId: string };

/**
 * What the learner's study day already holds, across goals: a say-it in a block this rebuild keeps.
 * A goal's own pending blocks are rebuilt, so only extra ones (kept) count among them.
 */
async function loadHeldSayIts({
  goalId,
  localDate,
  userId,
}: {
  goalId: string;
  localDate: Date;
  userId: string;
}) {
  const blocks = await prisma.studySessionBlock.findMany({
    select: { kind: true, payload: true, session: { select: { goalId: true } }, status: true },
    where: { kind: { in: ["practice", "review"] }, session: { localDate, userId } },
  });

  const held = blocks.flatMap((block) => {
    const payload = readBlockPayload(block);
    const rebuilt = block.session.goalId === goalId && block.status === "pending" && !payload.extra;

    return payload.sayIt && !rebuilt ? [{ kind: block.kind, sayIt: payload.sayIt }] : [];
  });

  return {
    practice: held.some(({ kind }) => kind === "practice"),
    review: held.some(({ kind }) => kind === "review"),
    stepIds: new Set(held.map(({ sayIt }) => readSayItLesson(sayIt).step.id)),
  };
}

async function loadSaid({ skillIds, userId }: { skillIds: readonly string[]; userId: string }) {
  const attempts = await prisma.attempt.findMany({
    orderBy: [{ answeredAt: "desc" }, { id: "desc" }],
    select: {
      answeredAt: true,
      isCorrect: true,
      step: { select: { id: true, sentenceId: true, skillId: true } },
    },
    take: SAID_LOOKBACK,
    where: { step: { kind: "spokenAnswer", skillId: { in: [...skillIds] } }, userId },
  });

  const said = new Map<string, Said>();

  for (const { answeredAt, isCorrect, step } of attempts) {
    if (step?.skillId && !said.has(step.id)) {
      said.set(step.id, {
        answeredAt,
        isCorrect,
        sentenceId: step.sentenceId,
        skillId: step.skillId,
      });
    }
  }

  return said;
}

/** Missed first, then due, each least recently said first; neither missed nor due isn't asked. */
function rankSaid({
  dueSkillIds,
  said,
  skipSentenceIds,
}: {
  dueSkillIds: ReadonlySet<string>;
  said: ReadonlyMap<string, Said>;
  skipSentenceIds: ReadonlySet<string | null>;
}) {
  const ranked = [...said].flatMap(([stepId, entry]): RankedSaid[] => {
    if (skipSentenceIds.has(entry.sentenceId)) {
      return [];
    }

    if (!entry.isCorrect) {
      return [{ ...entry, source: "missed", stepId }];
    }

    return dueSkillIds.has(entry.skillId) ? [{ ...entry, source: "due", stepId }] : [];
  });

  return ranked
    .toSorted(
      (a, b) =>
        Number(a.source === "due") - Number(b.source === "due") ||
        a.answeredAt.getTime() - b.answeredAt.getTime() ||
        a.stepId.localeCompare(b.stepId),
    )
    .slice(0, MAX_CANDIDATES);
}

function isSayable(lesson: { step: { kind: string } }): lesson is SayItLesson {
  return "listening" in lesson.step && lesson.step.listening !== null;
}

/**
 * A conversation-focused language goal's sentences to say out loud today, from lesson speaking
 * screens the learner already met. Undefined when the goal gets none: balanced, speaking skipped,
 * or the day already holds both of its say-its.
 */
export async function loadSayItWork({
  goal,
  localDate,
  now,
  settings,
  skillIds,
  until,
  userId,
}: {
  goal: Goal;
  localDate: Date;
  now: Date;
  settings: Pick<PlanSettings, "skippedActivities">;
  skillIds: readonly string[];
  /** The end of today's review horizon: a skill due by then is due today. */
  until: Date;
  userId: string;
}): Promise<SayItWork | undefined> {
  if (
    goal.kind !== "language" ||
    readLanguageFocus(readGoalDetails(goal)) !== "conversation" ||
    settings.skippedActivities.includes("speaking")
  ) {
    return undefined;
  }

  const [held, said] = await Promise.all([
    loadHeldSayIts({ goalId: goal.id, localDate, userId }),
    loadSaid({ skillIds, userId }),
  ]);

  if ((held.practice && held.review) || said.size === 0) {
    return undefined;
  }

  const sentenceIds = [...said.values()].flatMap(({ sentenceId }) => sentenceId ?? []);

  const [due, practicing] = await Promise.all([
    prisma.learnerSkill.findMany({
      select: { skillId: true },
      where: { due: { lte: until }, skillId: { in: [...skillIds] }, userId },
    }),
    prisma.pronunciationReview.findMany({
      select: { sentenceId: true },
      where: { dueAt: { lte: now }, sentenceId: { in: sentenceIds }, userId },
    }),
  ]);

  const ranked = rankSaid({
    dueSkillIds: new Set(due.map(({ skillId }) => skillId)),
    said: new Map([...said].filter(([stepId]) => !held.stepIds.has(stepId))),
    skipSentenceIds: new Set(practicing.map(({ sentenceId }) => sentenceId)),
  });

  const stepIds = ranked.map(({ stepId }) => stepId);

  const [rows, mistakes] = await Promise.all([
    findPlayableStepRows({ stepIds, userId }),
    prisma.mistake.findMany({
      select: { id: true, stepId: true },
      where: { ...openVisibleMistakeWhere, stepId: { in: stepIds }, userId },
    }),
  ]);

  const replays = await loadLessonReplays(rows);

  const candidates = ranked.flatMap(({ skillId, source, stepId }): SayItCandidate[] => {
    const lesson = replays.get(stepId)?.find((replay) => isSayable(replay));

    if (!lesson || !isSayable(lesson)) {
      return [];
    }

    const mistakeIds = mistakes.flatMap((mistake) => (mistake.stepId === stepId ? mistake.id : []));
    return [{ lesson, mistakeIds, skillId, source }];
  });

  return candidates.length > 0
    ? { candidates, practice: !held.practice, review: !held.review }
    : undefined;
}
