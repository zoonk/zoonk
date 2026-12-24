import "server-only";
import { askSchool } from "../access/run-school-capability";
import { listTrackItems } from "../library/teaching-tracks";
import { listTeaching } from "./list-teaching";

export type PlanForSkill = {
  /** Null for the whole class. */
  gradeKey: string | null;
  isWritten: boolean;
  itemId: string;
  title: string;
  /** The class did it before, so another activity is what helps. */
  wasTaught: boolean;
};

/**
 * Where a class would learn one skill, for "Teach it again" and "Start with this": the item of its own
 * curriculum behind the skill, a written one first. Null when nothing it follows has the skill.
 */
export async function getPlanForSkill({
  classSubjectId,
  skillId,
}: {
  classSubjectId: string;
  skillId: string;
}): Promise<PlanForSkill | null> {
  "use cache: private";

  const answer = await askSchool(listTeaching, { range: { days: 0, kind: "ahead" } });

  if (answer.status !== "ready") {
    return null;
  }

  const tracks = answer.data.tracks.filter((track) => track.classSubjectId === classSubjectId);

  const found = await Promise.all(
    tracks.map(async ({ gradeKey, isOneOfSeveral, taughtItemIds, ...track }) => {
      const items = await listTrackItems({ ...track, gradeKey, isOneOfSeveral, taughtItemIds });

      return items
        .filter(({ skillIds }) => skillIds.includes(skillId))
        .map(({ id, isWritten, title }) => ({
          gradeKey: isOneOfSeveral ? gradeKey : null,
          isWritten,
          itemId: id,
          title,
          wasTaught: taughtItemIds.includes(id),
        }));
    }),
  );

  const fits = found.flat();
  return fits.find(({ isWritten }) => isWritten) ?? fits[0] ?? null;
}
