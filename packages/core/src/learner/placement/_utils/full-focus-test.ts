import { type GoalPlan } from "../../_utils/goal-skill-graph";
import { isLowGuessTap } from "../../_utils/placement-guess-rate";
import { getFullTestQuestions } from "../focus-test-rules";
import {
  ANSWERS_PER_TOPIC,
  type FullTestTopic,
  chooseFullTestTopic,
  listFullTestTopics,
  listOpenTopics,
  listShownTopicIds,
} from "../full-focus-search";
import { PRIOR_BELIEF, getOwnBeliefs, getPlacementPriors } from "../placement-beliefs";
import { buildSkillGraph } from "../placement-graph";
import { type PlacementItemCandidate } from "../placement-item-choice";
import { type OwnLevel } from "../placement-steps";
import { type TestTurn } from "./focus-test-setup";
import { type loadEvidence, toPlacementEvidence } from "./placement-evidence";

type Attempts = Awaited<ReturnType<typeof loadEvidence>>["attempts"];

type FullTestFacts = {
  attempts: Attempts;
  everyTopic: boolean;
  items: readonly PlacementItemCandidate[];
  knownAreas: readonly string[];
  ownLevel: OwnLevel | null;
  plan: GoalPlan;
  /** Topics whose own answers already skip their lessons for good. */
  provenSkillIds: readonly string[];
  today: Date;
  turn: TestTurn;
};

function splitAttempts({ attempts, turn }: Pick<FullTestFacts, "attempts" | "turn">) {
  const id = turn.progress.sitting?.id;

  return {
    earlier: attempts.filter((attempt) => !id || attempt.focusTestId !== id),
    sitting: attempts.filter((attempt) => id && attempt.focusTestId === id),
  };
}

function getMissed(own: Attempts, today: Date): FullTestTopic["missed"] {
  if (own.some((attempt) => !attempt.isCorrect && attempt.localDate >= today)) {
    return "today";
  }

  return own.at(-1)?.isCorrect === false ? "before" : null;
}

function readMissed(earlier: Attempts, today: Date): Map<string, FullTestTopic["missed"]> {
  const bySkill = Map.groupBy(earlier, (attempt) => attempt.skillId ?? "");

  return new Map([...bySkill].map(([skillId, own]) => [skillId, getMissed(own, today)]));
}

/** Lessons left on each topic; one the plan has laid out no lesson for yet still counts as one. */
function countLessonsLeft({
  plan,
  provenSkillIds,
}: Pick<FullTestFacts, "plan" | "provenSkillIds">) {
  const items = Map.groupBy(
    plan.items.flatMap((item) => item.skillIds.map((id) => ({ id, status: item.status }))),
    (item) => item.id,
  );

  const proven = new Set(provenSkillIds);

  return (skillId: string): number => {
    const own = items.get(skillId);

    if (proven.has(skillId)) {
      return 0;
    }

    return own ? own.filter((item) => item.status === "todo").length : 1;
  };
}

function listTopics(facts: FullTestFacts): FullTestTopic[] {
  const { attempts, items, knownAreas, ownLevel, plan, provenSkillIds, today, turn } = facts;
  const { earlier } = splitAttempts({ attempts, turn });
  const missed = readMissed(earlier, today);
  const lessonsLeft = countLessonsLeft({ plan, provenSkillIds });

  const beliefs = getOwnBeliefs({
    evidence: earlier.flatMap((attempt) => toPlacementEvidence(attempt) ?? []),
    priors: getPlacementPriors({ knownAreas, ownLevel, skills: turn.skills }),
  });

  const taps = Map.groupBy(
    items.filter((item) => !item.seen && isLowGuessTap(item)),
    (item) => item.skillId,
  );

  const checked = new Set(
    turn.progress.subjects.filter((subject) => subject.part === null).map((subject) => subject.key),
  );

  return turn.skills
    .toSorted((a, b) => a.order - b.order)
    .flatMap((skill) => {
      const subject = turn.subjectOf(skill.id);

      return subject && checked.has(subject) && !skill.removed
        ? [
            {
              belief: beliefs.get(skill.id) ?? PRIOR_BELIEF,
              id: skill.id,
              lessons: lessonsLeft(skill.id),
              missed: missed.get(skill.id) ?? null,
              questions: taps.get(skill.id)?.length ?? 0,
              subject,
            },
          ]
        : [];
    });
}

/** The full Focus test as the plan and the learner's answers leave it, open or not. */
export function readFullTest(facts: FullTestFacts) {
  const { sitting } = splitAttempts(facts);

  const test = {
    answers: sitting.flatMap((attempt) =>
      attempt.skillId ? [{ correct: attempt.isCorrect, skillId: attempt.skillId }] : [],
    ),
    everyTopic: facts.everyTopic,
    graph: buildSkillGraph(facts.turn.skills),
    topics: listTopics(facts),
  };

  const shares = new Map(
    facts.turn.progress.subjects.map((subject) => [subject.key, subject.share]),
  );

  const questions = getFullTestQuestions({
    paperQuestions: facts.turn.setup.paperQuestions,
    topics: listOpenTopics(test).length,
  });

  const ahead = new Set(test.topics.filter((topic) => topic.lessons > 0).map((topic) => topic.id));

  return {
    questions,
    shares,
    /** The topics the open sitting showed, whose lessons its end leaves out. */
    shownSkillIds: listShownTopicIds(test).filter((id) => ahead.has(id)),
    test,
    /** What a start must have written before the test can reach it. */
    unwrittenSkillIds: () => {
      const ready = new Map(test.topics.map((topic) => [topic.id, topic.questions]));

      return listFullTestTopics({ ...test, questions, shares }).filter(
        (id) => (ready.get(id) ?? 0) < ANSWERS_PER_TOPIC,
      );
    },
  };
}

type FullTest = ReturnType<typeof readFullTest>;

/** The two questions on a topic ask in different ways when they can. */
function pickTap({
  attempts,
  items,
  skillId,
}: Pick<FullTestFacts, "attempts" | "items"> & { skillId: string }) {
  const taps = items.filter(
    (item) => item.skillId === skillId && !item.seen && isLowGuessTap(item),
  );

  const last = attempts.findLast((attempt) => attempt.skillId === skillId)?.item?.format;
  return taps.find((item) => item.format !== last) ?? taps[0] ?? null;
}

function isReady(topic: FullTestTopic): boolean {
  return topic.questions >= ANSWERS_PER_TOPIC;
}

/** The open full test's next question, in the shape `findNextQuestion` gives. */
export function findFullTestQuestion({
  attempts,
  full: { shares, test },
  items,
  preparingSkillIds,
  waitsForExam,
}: Pick<FullTestFacts, "attempts" | "items"> & {
  full: FullTest;
  preparingSkillIds: ReadonlySet<string>;
  waitsForExam: boolean;
}) {
  const ready = chooseFullTestTopic({ ...test, isAskable: isReady, shares });

  const skillId =
    ready ??
    chooseFullTestTopic({ ...test, isAskable: (topic) => preparingSkillIds.has(topic.id), shares });

  const waiting = ready === null && skillId !== null;
  const item = ready && !waitsForExam ? pickTap({ attempts, items, skillId: ready }) : null;

  return {
    askableSkillIds: new Set(test.topics.filter((topic) => isReady(topic)).map(({ id }) => id)),
    item,
    skillId: item || waiting ? skillId : null,
    waiting,
  };
}
