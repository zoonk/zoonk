import { type ExamKnowledge } from "./exam-knowledge";
import { type SkillLessonOrders } from "./topic-lessons";

export type ExamTopic = {
  /** They keep getting its questions wrong, or got one wrong in the latest mock. */
  missed: boolean;
  /** The notice's subject the topic counts for; null when the notice splits no score. */
  subject: string | null;
  /** How much of the exam its lessons can still win this learner. */
  value: number;
};

export type ExamTopicFacts = ExamKnowledge & {
  askedOften: readonly string[];
  /** Topics they keep getting wrong (`getSkillMistakeSignal`). */
  stuck: ReadonlySet<string>;
  /** How much of the exam each topic's lessons can win (`getExamWorth`). */
  worth: ReadonlyMap<string, number>;
};

export type ExamOrder = {
  kind: "exam";
  /** The keys of lessons the learner asked for to go deeper. */
  asked: ReadonlySet<string>;
  lessonOrders: SkillLessonOrders;
  /** The topics of each part of the exam the learner asked for by name (`focusParts`). */
  named: readonly (readonly string[])[];
  proven: ReadonlySet<string>;
  topics: ReadonlyMap<string, ExamTopic>;
};
