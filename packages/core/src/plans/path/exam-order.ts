import { type ExamKnowledge } from "./exam-knowledge";
import { type SkillLessonOrders } from "./topic-lessons";

export type ExamTopic = {
  /** The notice's subject the topic counts for; null when the notice splits no score. */
  subject: string | null;
  /** How much of the exam its lessons can still win this learner. */
  value: number;
};

/** What a path reads about an exam's topics before it orders them. */
export type ExamTopicFacts = ExamKnowledge & {
  /** The topics its past papers ask a lot. */
  askedOften: readonly string[];
  /** How much of the exam each topic's lessons can win (`getExamWorth`). */
  worth: ReadonlyMap<string, number>;
};

/** What orders an exam's path (`orderVisits`). */
export type ExamOrder = {
  kind: "exam";
  /** The keys of lessons the learner asked for to go deeper. */
  asked: ReadonlySet<string>;
  lessonOrders: SkillLessonOrders;
  /** Topics the learner has shown they know. */
  proven: ReadonlySet<string>;
  topics: ReadonlyMap<string, ExamTopic>;
};
