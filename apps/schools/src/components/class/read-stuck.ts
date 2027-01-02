import "server-only";
import { getClassLearning } from "@zoonk/core/schools/day/get-class-learning";
import { type SeenClass } from "@zoonk/core/schools/day/see-class";
import { type ClassPaths, getClassPaths } from "@zoonk/core/schools/paths/get-paths";
import { type StuckGroup } from "./stuck-cover";

type Asked = Pick<SeenClass, "hasLessons" | "id" | "may" | "subjects">;

/** What's known of the subjects this person has there, where the class was given anything. */
async function readLearning({ may, subjects }: Asked) {
  const learned = await Promise.all(
    subjects
      .filter(({ hasWork }) => hasWork && may.seeLearning)
      .map(async ({ id }) => ({ id, learning: await getClassLearning({ classSubjectId: id }) })),
  );

  return learned.flatMap(({ id, learning }) => (learning ? [{ id, learning }] : []));
}

/** Who needs a hand and how far along everybody's path is. Nothing for whoever doesn't see what students learn. */
export async function readClassPaths({ hasLessons, id: classId, may }: Asked): Promise<ClassPaths> {
  const answer = hasLessons && may.seeLearning ? await getClassPaths({ classId }) : null;
  return answer?.status === "ready" ? answer.data : { needs: [], paths: [] };
}

/** How many of a class need a hand with something, each counted once: the ones its students' page opens on. */
export async function countStuck(asked: Asked): Promise<number> {
  if (asked.may.giveWork) {
    const { needs } = await readClassPaths(asked);
    return new Set(needs.flatMap(({ personIds }) => personIds)).size;
  }

  const learned = await readLearning(asked);
  return new Set(learned.flatMap(({ learning }) => Object.keys(learning.needs))).size;
}

/** Who's stuck on the same thing, in every subject this person has there, the largest group first. */
export async function readStuckGroups(asked: Asked): Promise<StuckGroup[]> {
  const learned = await readLearning(asked);

  return learned
    .flatMap(({ id: classSubjectId, learning: { groups, skills } }) =>
      groups.map((group) => ({
        ...group,
        classSubjectId,
        skillName: skills.find(({ id }) => id === group.skillId)?.name ?? "",
      })),
    )
    .toSorted((a, b) => b.personIds.length - a.personIds.length);
}
