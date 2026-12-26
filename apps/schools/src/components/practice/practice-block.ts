import { type seePractice } from "@zoonk/core/schools/work/practice";
import { type StudyBlockDetail } from "@zoonk/learn/session/session-types";
import { type z } from "zod";

type Practice = NonNullable<z.output<typeof seePractice.output>>;

/** What a school's practice has none of: a plan, a prize, a fight, an exam and a lesson behind it. */
const NOTHING_ELSE = {
  areaId: null,
  areas: [],
  brainPower: 0,
  canDo: null,
  canTestOut: false,
  capsules: [],
  chapterId: null,
  checkpoint: null,
  estimatedBrainPower: 0,
  estimatedMinutes: 0,
  fullReview: false,
  goalConnection: null,
  lesson: null,
  lessonId: null,
  maps: null,
  mistakesOnly: false,
  netScored: false,
  oftenTested: false,
  opensInPlayer: false,
  patternId: null,
  planItemId: null,
  planItemKey: null,
  position: 0,
  refresh: false,
  reinforcement: false,
  returning: null,
  screen: "session",
  subject: null,
  topics: [],
} as const;

type Asked = Practice["questions"][number];
type Graded = Exclude<Asked, { format: "essay" | "spoken" }>;

/** All of them: practice is only picked from what code can grade by itself. */
function isGradedByCode(question: Asked): question is Graded {
  return question.format !== "essay" && question.format !== "spoken";
}

/** The questions as the shared player takes them. Each goes by its own id in what was given. */
export function toPracticeBlock({
  assignmentId,
  practice: { questions, title },
}: {
  assignmentId: string;
  practice: Practice;
}): StudyBlockDetail {
  return {
    block: {
      ...NOTHING_ELSE,
      answered: questions.filter(({ answered }) => answered).length,
      areas: [],
      capsules: [],
      id: assignmentId,
      kind: "practice",
      questions: questions.length,
      status: "active",
      title,
      topics: [],
    },
    hints: true,
    questions: questions
      .filter((question) => isGradedByCode(question))
      .map(({ answered, citation, questionId, skillId, ...question }) => ({
        ...question,
        answered: answered && { ...answered, blank: false },
        capsuleKey: null,
        citation: citation
          ? { checkedAt: null, publisher: null, text: citation, title: null, url: null }
          : null,
        drill: null,
        itemId: questionId,
        mistakeId: null,
        quoted: false,
        skillId: skillId ?? "",
      })),
    sayIt: null,
    trueFalseLabels: "trueFalse",
  };
}
