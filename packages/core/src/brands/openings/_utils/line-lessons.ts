import "server-only";
import { db } from "@zoonk/db";
import { getOpeningChapterKey } from "./opening-chapter";

type TaughtLine = { id: string; skills: readonly { skillId: string }[] };

/** How many of the job's own lessons in a language teach each line. */
export async function countLineLessons({
  language,
  lines,
  openingId,
}: {
  language: string;
  lines: readonly TaughtLine[];
  openingId: string;
}): Promise<Map<string, number>> {
  const skillIds = [
    ...new Set(lines.flatMap(({ skills }) => skills.map(({ skillId }) => skillId))),
  ];

  if (skillIds.length === 0) {
    return new Map();
  }

  const links = await db.query.lessonSkills.findMany({
    where: {
      lesson: { chapters: { chapter: { identityKey: getOpeningChapterKey(openingId), language } } },
      skillId: { in: skillIds },
    },
  });

  return new Map(
    lines.map(({ id, skills }) => {
      const own = new Set(skills.map(({ skillId }) => skillId));

      const lessons = links
        .filter(({ skillId }) => own.has(skillId))
        .map(({ lessonId }) => lessonId);

      return [id, new Set(lessons).size];
    }),
  );
}
