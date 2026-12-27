import { type Work, type WorkAnswer } from "@zoonk/db";
import { type z } from "zod";
import { type AssignmentContent, FIRST_VERSION } from "../work/assignment-content";
import { groupBySkill, type skillPointsSchema } from "./by-skill";

/** What one student got of each skill their own version of a test asked. */
export function scoreSkills({
  content: { questions, versions },
  work,
}: {
  content: AssignmentContent<"test">;
  work:
    | (Pick<Work, "variant"> & { answers: readonly Pick<WorkAnswer, "points" | "questionKey">[] })
    | undefined;
}): z.output<typeof skillPointsSchema>[] {
  const own = (versions[work?.variant ?? FIRST_VERSION] ?? []).flatMap(({ questionId }) => {
    const question = questions.find(({ id }) => id === questionId);
    const answer = work?.answers.find(({ questionKey }) => questionKey === questionId);

    return question
      ? [
          {
            outOf: question.points,
            points: answer?.points ?? (question.everyoneGetsPoints ? question.points : 0),
            skill: question.skillId ? { id: question.skillId, name: "" } : null,
          },
        ]
      : [];
  });

  return groupBySkill(own).map(({ questions: asked, skill }) => ({
    outOf: asked.reduce((sum, { outOf }) => sum + outOf, 0),
    points: asked.reduce((sum, { points }) => sum + points, 0),
    skill,
  }));
}
