import { type Filter, and } from "@zoonk/db";
import { type LearnerScope } from "../../learner/_utils/learner-scope";

/**
 * A lesson, chapter or question has one thread, whichever goal it was asked about in, so a company's
 * site shows and answers only the questions of its own goals.
 */
export function questionsOf({ organizationId, userId }: LearnerScope): Filter<"LessonQuestion"> {
  return (question) =>
    and(
      question.thread.some({ userId }),
      ...(organizationId ? [question.goal.some({ organizationId })] : []),
    );
}
