import "server-only";
import { createReadStream } from "node:fs";
import { resolve } from "node:path";
import { createInterface } from "node:readline";
import { addIsoDays, getIsoDay } from "@zoonk/utils/calendar-day";
import { type z } from "zod";
import { readSharedLibrary } from "../access/shared-library";
import { workInSchool } from "../access/work-in-school";
import { loadCurriculum } from "../curricula/load-curriculum";
import { loadOfficialCurricula } from "../curricula/official-curricula";
import { type classMeetsSchema } from "../day/class-meets";
import { findCurriculum } from "../places/curricula-for";
import { getWeekday } from "../places/date-rules";
import { loadReadingTexts } from "../reading/load-reading-texts";
import { readYear } from "../years/saved-year";
import { PLACE_CURRICULA } from "./place-curricula";
import { seededId, seededSubjectId } from "./seeded-ids";

const TEXAS_SAMPLE = resolve(import.meta.dirname, "../../../fixtures/learning-commons-sample");

/**
 * Brazil's whole curriculum and our texts to read aloud, which come with us, and a few of the Texas standards. Whoever loaded the real
 * file keeps it: the sample would read as a release that dropped almost everything.
 */
export async function seedCurricula(): Promise<void> {
  await loadOfficialCurricula({ release: null, source: "bncc" });
  await loadOfficialCurricula({ release: null, source: "saeb" });
  await loadReadingTexts();

  for (const curriculum of PLACE_CURRICULA) {
    // oxlint-disable-next-line no-await-in-loop -- A database has few connections, and the rest of the seed waits for them.
    await loadCurriculum(curriculum);
  }

  const texas = await readSharedLibrary((db) =>
    db.curriculumFramework.findFirst({ select: { id: true }, where: { place: "US-TX" } }),
  );

  if (texas) {
    return;
  }

  await loadOfficialCurricula({
    openLines: (file) =>
      createInterface({
        crlfDelay: Number.POSITIVE_INFINITY,
        input: createReadStream(resolve(TEXAS_SAMPLE, `${file}.jsonl`)),
      }),
    release: null,
    source: "learning-commons",
  });
}

export type SeededTeaching = {
  /** The weekdays it meets, from Monday, and when. */
  meets: z.input<typeof classMeetsSchema>;
  name: string;
  subject: string;
  /** How many of its curriculum's items were taught. */
  taught: number;
};

/** A class's math follows its grade's course. */
export async function followCourse({
  className,
  courseId,
  grade,
  key,
}: {
  className: string;
  courseId: string;
  grade: string;
  key: string;
}): Promise<void> {
  await workInSchool(seededId(key, "school"), ({ db }) =>
    db.classSubject.update({
      data: { grades: [{ course: courseId, grade }] },
      where: { id: seededSubjectId(key, { name: className, subject: "math" }) },
    }),
  );
}

/** When each subject meets and what was taught in it so far, on its last class days. */
export async function writeTeaching({
  key,
  teaching,
  timeZone,
}: {
  key: string;
  teaching: readonly SeededTeaching[];
  timeZone: string;
}): Promise<void> {
  const today = getIsoDay({ now: new Date(), timeZone });

  await workInSchool(seededId(key, "school"), async ({ db }) => {
    const { rules } = await readYear(db, seededId(key, "year"));

    // One transaction has one connection, so these take turns.
    for (const { meets, name, subject, taught } of teaching) {
      const id = seededSubjectId(key, { name, subject });

      // oxlint-disable-next-line no-await-in-loop -- See above.
      const { schoolClass } = await db.classSubject.update({
        data: { meets },
        select: { schoolClass: { select: { gradeKeys: true } } },
        where: { id },
      });

      const [grade = ""] = schoolClass.gradeKeys;
      const publisherId = findCurriculum({ day: rules.starts, grade, place: rules, subject });

      // oxlint-disable-next-line no-await-in-loop -- See above.
      const items = await db.curriculumItem.findMany({
        orderBy: { position: "asc" },
        select: { id: true },
        where: {
          framework: { publisherId: publisherId ?? "" },
          gradeKeys: { has: grade },
          isTeachable: true,
          subjectKeys: { has: subject },
        },
      });

      const done = items.slice(0, taught);
      const weekdays = new Set(meets.map(({ day }) => day));

      const days = Array.from({ length: 200 }, (_, index) =>
        addIsoDays({ day: today, days: -index - 1 }),
      ).filter((day) => day >= rules.starts && weekdays.has(getWeekday(day)));

      // oxlint-disable-next-line no-await-in-loop -- See above.
      await db.classSession.createMany({
        data: done.flatMap((item, index) => {
          const day = days[index];

          return day
            ? [
                {
                  classSubjectId: id,
                  day: new Date(day),
                  state: "taught" as const,
                  taughtItemIds: [item.id],
                },
              ]
            : [];
        }),
        skipDuplicates: true,
      });
    }
  });
}
