import "server-only";
import { askTeaching, findFollowed, listTrackItems } from "../library/teaching-tracks";

/**
 * Where a class would learn one skill, for "Teach it again" and "Start with this": the item of its own
 * curriculum behind the skill, what's ready for it, and whether the class was already taught it, when
 * another activity is what helps. Null when nothing it follows has the skill.
 */
export async function getPlanForSkill({
  classSubjectId,
  gradeKey,
  skillId,
  today,
}: {
  classSubjectId: string;
  gradeKey: string;
  skillId: string;
  today: string;
}): Promise<{ isWritten: boolean; itemId: string; title: string; wasTaught: boolean } | null> {
  "use cache: private";

  const answer = await askTeaching({ until: today });

  if (answer.status !== "ready") {
    return null;
  }

  const track = findFollowed({ classSubjectId, gradeKey, tracks: answer.data.tracks });
  const items = track ? await listTrackItems(track) : [];
  const fits = items.filter(({ skillIds }) => skillIds.includes(skillId));
  const item = fits.find(({ isWritten }) => isWritten) ?? fits[0];

  return item && track
    ? {
        isWritten: item.isWritten,
        itemId: item.id,
        title: item.title,
        wasTaught: track.taughtItemIds.includes(item.id),
      }
    : null;
}
