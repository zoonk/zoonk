import "server-only";
import { type Filter, db } from "@zoonk/db";
import { LISTED_COURSE } from "../../academy/listed-course";
import { getOpeningChapterKey } from "./opening-chapter";

type TaughtLine = { id: string; skills: readonly { skillId: string }[] };

/** The job's own lessons in a language, and the ones of the courses on the company's page. */
function lessonsFor({
  language,
  openingId,
  organizationId,
}: {
  language: string;
  openingId: string;
  organizationId: string;
}) {
  return {
    chapters: {
      chapter: {
        OR: [
          { identityKey: getOpeningChapterKey(openingId) },
          { courses: { course: { academyCourse: LISTED_COURSE, organizationId } } },
        ],
        language,
      },
    },
  } satisfies Filter<"lessons">;
}

/** How many of those lessons teach each line. */
export async function countLineLessons({
  language,
  lines,
  openingId,
  organizationId,
}: {
  language: string;
  lines: readonly TaughtLine[];
  openingId: string;
  organizationId: string;
}): Promise<Map<string, number>> {
  const skillIds = [
    ...new Set(lines.flatMap(({ skills }) => skills.map(({ skillId }) => skillId))),
  ];

  if (skillIds.length === 0) {
    return new Map();
  }

  const links = await db.query.lessonSkills.findMany({
    where: {
      lesson: lessonsFor({ language, openingId, organizationId }),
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
