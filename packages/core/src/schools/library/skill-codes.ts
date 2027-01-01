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
 * The curriculum's codes of each skill. A skill comes back year after year, so it's the code of these students' own
 * grade, or else of the nearest one before it: what somebody in 7th still needs can be 5th grade's.
 */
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

  const coded = items.flatMap(({ code, gradeKeys, id: itemId, skillIds: own }) => {
    const places = gradeKeys.map((key) => grades.indexOf(key)).filter((place) => place >= 0);
    return code ? [{ code, itemId, place: Math.min(grades.length, ...places), skillIds: own }] : [];
  });

  return new Map(
    skillIds.map((skillId) => {
      const own = coded.filter((item) => item.skillIds.includes(skillId));
      const nearest = Math.min(...own.map(({ place }) => place));

      return [
        skillId,
        own
          .filter(({ place }) => place === nearest)
          .slice(0, MOST_CODES)
          .map(({ code, itemId }) => ({ code, itemId })),
      ];
    }),
  );
}
