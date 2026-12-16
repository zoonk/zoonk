import {
  LOW_GUESS_ANSWERS_TO_SKIP,
  isLowGuessTap,
  isQuickChoice,
} from "../../_utils/placement-guess-rate";
import { getConfirmationEvidence } from "../../_utils/skill-claims";
import { getTestQuestionStatuses } from "../focus-test-progress";
import { PRIOR_BELIEF, getOwnBeliefs } from "../placement-beliefs";
import { type PlacementItemCandidate } from "../placement-item-choice";
import { readSkillStatuses, toOwnAnswer } from "../placement-known";
import { getSkillPlacementStatus, isOpen } from "../placement-status";
import { type TestTurn } from "./focus-test-setup";
import { type TestSkillAnswers } from "./placement-evidence";

type StatusFacts = Parameters<typeof readSkillStatuses>[0] & {
  items: readonly PlacementItemCandidate[];
  testSkills: readonly TestSkillAnswers[];
  today: Date;
  turn: TestTurn | null;
};

function remainingQuestions({
  answers,
  items,
  today,
}: Pick<StatusFacts, "answers" | "items" | "today">) {
  const { blockedOn, quick, lowGuess } = getConfirmationEvidence(
    answers.map((answer) => toOwnAnswer(answer)),
  );

  if (!blockedOn || blockedOn >= today) {
    return [];
  }

  const choices = items.filter((item) => isQuickChoice(item));
  const taps = items.filter((item) => isLowGuessTap(item));
  const needed = LOW_GUESS_ANSWERS_TO_SKIP - lowGuess.length;

  if (taps.length < needed) {
    return [];
  }

  if (quick.length === 0) {
    return choices;
  }

  return needed > 0 ? taps : [...choices, ...taps];
}

export function readStatuses({ items, testSkills, today, turn, ...facts }: StatusFacts) {
  const statuses = readSkillStatuses(facts);

  const available = Map.groupBy(
    items.filter((item) => !item.seen),
    (item) => item.skillId,
  );

  const answers = Map.groupBy(facts.answers, (answer) => answer.skillId);

  const own = getOwnBeliefs({
    evidence: facts.answers,
    priors: new Map(facts.skills.map((skill) => [skill.id, PRIOR_BELIEF])),
  });

  const routed = new Map(statuses);

  for (const [skillId, status] of statuses) {
    const unseen = available.get(skillId) ?? [];

    if (status === "missed") {
      const questions = remainingQuestions({
        answers: answers.get(skillId) ?? [],
        items: unseen,
        today,
      });

      if (questions.length > 0) {
        routed.set(skillId, "unsure");
        available.set(skillId, questions);
      }
    } else if (
      isOpen(status) &&
      !unseen.some((item) => isLowGuessTap(item)) &&
      getSkillPlacementStatus(own.get(skillId)) === "known"
    ) {
      routed.set(skillId, "known");
    }
  }

  const questionStatuses = turn
    ? getTestQuestionStatuses({
        areaOf: (skillId) => turn.setup.areaOf.get(skillId) ?? null,
        statuses: routed,
        subjects: turn.setup.subjects,
        testSkills,
      })
    : routed;

  return { questionStatuses, questions: [...available.values()].flat(), statuses: routed };
}
