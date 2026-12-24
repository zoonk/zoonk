import "server-only";
import { type Mistake, type MistakePracticeRound, listOf } from "@zoonk/db";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import {
  findNextRule,
  loadMistakeRules,
  loadRuleMistakes,
} from "../../language/patterns/mistake-rules";
import { type LearnerScope } from "../../learner/_utils/learner-scope";
import { getUnservedMistakeIds, readBlockPayload } from "../../sessions/block-payload";
import { QUESTION_CAP } from "../../sessions/question-cap";
import { type MistakePracticeInput } from "../contract";
import { listReadyMistakes } from "../mistake-availability";
import { selectMistakesToPractice } from "../mistake-drills";
import { narrowToSkill } from "./mistake-scope";
import { findPracticeMock } from "./mock-practice";
import { findPracticeBlock, loadPendingBlockMistakes } from "./practice-block";
import { loadPracticeEntries } from "./practice-entries";
import { roundSteps } from "./practice-round";
import { resolvePracticeScope } from "./practice-scope";

export async function resolveRunScope(input: MistakePracticeInput, learner: LearnerScope) {
  const { blockId, goalId, mockId, skillId } = input;

  if ((blockId && mockId) || ((blockId || mockId) && skillId)) {
    return null;
  }

  if (blockId) {
    const block = await findPracticeBlock({ blockId, learner });
    return block && { block, goal: block.session.goal, mockId: undefined, skillIds: null };
  }

  if (mockId) {
    const mock = await findPracticeMock({ learner, mockId });
    return mock && { block: null, goal: mock.goal, mockId, skillIds: null };
  }

  const scope = await resolvePracticeScope({ goalId, learner });
  return scope && { ...scope, block: null, mockId: undefined };
}

/**
 * What the run asks next. A new run opens with the newest rule its mistakes share: the questions on
 * it not asked yet, then the mistakes that show it, then the others.
 */
export async function loadRunMistakes({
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
  const owner = scope.goal ?? { userId };
  const { skillId } = input;

  const answered = new Set(round ? roundSteps(round).map((step) => step.mistakeId) : []);
  const pending = round ? listOf(round.mistakeIds).filter((id) => !answered.has(id)) : undefined;
  const skillIds = narrowToSkill({ scopeSkillIds: scope.skillIds, skillId });

  if (block) {
    const { mistakes, replays } = await loadPendingBlockMistakes({
      blockId: block.block.id,
      mistakeIds: ["completed", "skipped"].includes(block.block.status)
        ? []
        : (pending ?? getUnservedMistakeIds(readBlockPayload(block.block))),
      userId,
    });

    return {
      mistakes: mistakes.flatMap((mistake) => {
        const replay = replays.get(mistake.id);
        return replay ? [{ ...mistake, replay }] : [];
      }),
      rules: await loadMistakeRules({ mistakeIds: mistakes.map(({ id }) => id), owner }),
    };
  }

  const entries = await loadPracticeEntries({
    includeAllFormats: input.includeAllFormats,
    mistakeIds: pending,
    mockId,
    owner,
    skillIds,
  });

  const rules = await loadMistakeRules({
    mistakeIds: round ? listOf(round.mistakeIds) : entries.map(({ id }) => id),
    owner,
  });

  const next = pending
    ? rules.find((rule) => rule.unasked.some(({ id }) => pending.includes(id)))
    : findNextRule(rules);

  const ruleQuestions =
    next && !mockId && input.includeAllFormats
      ? await loadRuleMistakes({ rule: next, userId })
      : [];

  if (pending) {
    const byId = new Map([...ruleQuestions, ...entries].map((entry) => [entry.id, entry]));
    return { mistakes: pending.flatMap((id) => byId.get(id) ?? []), rules };
  }

  // A miss counts for the skill of the mistake behind the rule, so a run on other skills leaves it out.
  const questions = skillIds
    ? ruleQuestions.filter((question) => question.skillId && skillIds.includes(question.skillId))
    : ruleQuestions;

  const shared = new Set(questions.length > 0 ? next?.mistakeIds : []);

  const ordered = orderPractice({
    localDate: getDateInTimeZone({ date: now, timeZone }),
    mistakes: entries.filter(({ id }) => !shared.has(id)),
    mockId,
    timeZone,
  });

  return {
    mistakes: [...questions, ...entries.filter(({ id }) => shared.has(id)), ...ordered].slice(
      0,
      QUESTION_CAP,
    ),
    rules,
  };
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
