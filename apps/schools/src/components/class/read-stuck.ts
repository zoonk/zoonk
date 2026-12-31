import "server-only";
import { getClassLearning } from "@zoonk/core/schools/day/get-class-learning";
import { type SeenClass } from "@zoonk/core/schools/day/see-class";
import { listSkillsToGive } from "@zoonk/core/schools/work/get-to-give";
import { type StuckGroup } from "./stuck-cover";

type Asked = Pick<SeenClass, "may" | "subjects">;

/** What's known of the subjects this person has there, where the class was given anything. */
async function readLearning({ may, subjects }: Asked) {
  const learned = await Promise.all(
    subjects
      .filter(({ hasWork }) => hasWork && may.seeLearning)
      .map(async ({ id }) => ({ id, learning: await getClassLearning({ classSubjectId: id }) })),
  );

  return learned.flatMap(({ id, learning }) => (learning ? [{ id, learning }] : []));
}

/** How many of a class need a hand with something, each counted once. */
export async function countStuck(asked: Asked): Promise<number> {
  const learned = await readLearning(asked);
  return new Set(learned.flatMap(({ learning }) => Object.keys(learning.needs))).size;
}

/** Who's stuck on the same thing, in every subject this person has there, the largest group first. */
export async function readStuckGroups(asked: Asked): Promise<StuckGroup[]> {
  const learned = await readLearning(asked);

  const groups = await Promise.all(
    learned.flatMap(({ id: classSubjectId, learning: { groups: found, skills } }) =>
      found.map(async (group): Promise<StuckGroup> => {
        const { personIds, skillId } = group;

        const practice = await listSkillsToGive({ classSubjectId, personIds, skillIds: [skillId] });

        return {
          ...group,
          classSubjectId,
          hasPractice: practice.length > 0,
          skillName: skills.find(({ id }) => id === skillId)?.name ?? "",
        };
      }),
    ),
  );

  return groups.toSorted((a, b) => b.personIds.length - a.personIds.length);
}
