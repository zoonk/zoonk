import "server-only";
import { z } from "zod";
import { toIdKey } from "../../library/_utils/shared-rows";
import { findCurriculum } from "../places/curricula-for";
import { listItemsOfSkills } from "./exam-lists";

/** A curriculum some students follow, and their grades, theirs first and then the ones before it, the latest first. */
export const followedSchema = z
  .object({ framework: z.string(), grades: z.array(z.string()) })
  .meta({ id: "FollowedCurriculum" })
  .nullable();
export type Followed = z.output<typeof followedSchema>;

/** An official code, and its page in the library. */
export const skillCodeSchema = z
  .object({ code: z.string(), itemId: z.string() })
  .meta({ id: "SkillCode" });
export type SkillCode = z.output<typeof skillCodeSchema>;

const MOST_CODES = 2;

/** What a grade follows in a subject, for a read to hand on: its codes are everyone's, and found after it. */
export function toFollowed({
  curriculum,
  gradeKey,
  rules: { stages },
}: {
  curriculum: string | null;
  gradeKey: string;
  rules: Pick<Parameters<typeof findCurriculum>[0]["place"], "stages">;
}): Followed {
  const grades = stages.flatMap((stage) => stage.grades.map(({ key }) => key));
  const before = grades.slice(0, Math.max(0, grades.indexOf(gradeKey))).toReversed();
  return curriculum ? { framework: curriculum, grades: [gradeKey, ...before] } : null;
}

/** The same where nobody picked another for one class: a grade's results in a whole school or town. */
export function findFollowedInPlace({
  day,
  gradeKey,
  rules,
  subjectKey,
}: {
  day: string;
  gradeKey: string;
  rules: Parameters<typeof findCurriculum>[0]["place"];
  subjectKey: string;
}): Followed {
  const curriculum = findCurriculum({ day, grade: gradeKey, place: rules, subject: subjectKey });
  return toFollowed({ curriculum, gradeKey, rules });
}

/**
 * Of a curriculum's items about a skill, the ones for these students. A skill comes back year after year, so they're
 * their own grade's, or else the nearest one's before it: what somebody in 7th still needs can be 5th grade's. A later
 * grade's are theirs only where there's no other.
 */
export function listNearest<Item extends { gradeKeys: readonly string[] }>({
  grades,
  items,
}: {
  grades: readonly string[];
  items: readonly Item[];
}): Item[] {
  const placeOf = ({ gradeKeys }: Item) =>
    Math.min(
      grades.length,
      ...gradeKeys.map((key) => grades.indexOf(key)).filter((place) => place !== -1),
    );

  const nearest = Math.min(...items.map((item) => placeOf(item)));
  return items.filter((item) => placeOf(item) === nearest);
}

/** The curriculum's codes of each skill, for these students. */
export async function listSkillCodes({
  followed,
  skillIds,
}: {
  followed: Followed;
  skillIds: readonly string[];
}): Promise<Map<string, SkillCode[]>> {
  if (!followed || skillIds.length === 0) {
    return new Map();
  }

  const { framework, grades } = followed;
  const items = await listItemsOfSkills({ framework, skillIds: toIdKey([...skillIds]) });

  const coded = items.flatMap(({ code, id: itemId, ...item }) =>
    code ? [{ ...item, code, itemId }] : [],
  );

  return new Map(
    skillIds.map((skillId) => [
      skillId,
      listNearest({ grades, items: coded.filter((item) => item.skillIds.includes(skillId)) })
        .slice(0, MOST_CODES)
        .map(({ code, itemId }) => ({ code, itemId })),
    ]),
  );
}
