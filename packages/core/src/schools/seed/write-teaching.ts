import "server-only";
import { createReadStream } from "node:fs";
import { resolve } from "node:path";
import { createInterface } from "node:readline";
import { eq, foundRow, tables } from "@zoonk/db";
import { addIsoDays, getIsoDay } from "@zoonk/utils/calendar-day";
import { type z } from "zod";
import { readSharedLibrary } from "../access/shared-library";
import { workInSchool } from "../access/work-in-school";
import { loadCurriculum } from "../curricula/load-curriculum";
import { loadOfficialCurricula } from "../curricula/official-curricula";
import { type classMeetsSchema, listMeetings } from "../day/class-meets";
import { buildCalendar } from "../places/calendar";
import { findCurriculum } from "../places/curricula-for";
import { loadReadingTexts } from "../reading/load-reading-texts";
import { readYear } from "../years/saved-year";
import { PLACE_CURRICULA } from "./place-curricula";
import { type SeededName, seededId, seededPersonId, seededSubjectId } from "./seeded-ids";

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
    db.query.curriculumFrameworks.findFirst({ columns: { id: true }, where: { place: "US-TX" } }),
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
    db
      .update(tables.classSubjects)
      .set({ grades: [{ course: courseId, grade }] })
      .where(
        eq(tables.classSubjects.id, seededSubjectId(key, { name: className, subject: "math" })),
      )
      .returning()
      .then(foundRow),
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
      const { classId } = await db
        .update(tables.classSubjects)
        .set({ meets })
        .where(eq(tables.classSubjects.id, id))
        .returning({ classId: tables.classSubjects.classId })
        .then(foundRow);

      // oxlint-disable-next-line no-await-in-loop -- See above.
      const { gradeKeys } = await db.query.schoolClasses
        .findFirst({ columns: { gradeKeys: true }, where: { id: classId } })
        .then(foundRow);

      const [grade = ""] = gradeKeys;
      const publisherId = findCurriculum({ day: rules.starts, grade, place: rules, subject });

      // oxlint-disable-next-line no-await-in-loop -- See above.
      const items = await db.query.curriculumItems.findMany({
        columns: { id: true },
        orderBy: { position: "asc" },
        where: {
          framework: { publisherId: publisherId ?? "" },
          gradeKeys: { arrayContains: [grade] },
          isTeachable: true,
          subjectKeys: { arrayContains: [subject] },
        },
      });

      const done = items.slice(0, taught);
      const calendar = buildCalendar({ grade, rules });

      const days = Array.from({ length: 200 }, (_, index) =>
        addIsoDays({ day: today, days: -index - 1 }),
      ).filter((date) => listMeetings({ calendar, date, meets, rules }).length > 0);

      const sessions = done.flatMap((item, index) => {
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
      });

      if (sessions.length > 0) {
        // oxlint-disable-next-line no-await-in-loop -- See above.
        await db.insert(tables.classSessions).values(sessions).onConflictDoNothing();
      }
    }
  });
}

/** What a teacher who will be away left for whoever stands in: their next classes planned, and where they stopped. */
export async function leaveClasses({
  by,
  className,
  codes,
  key,
  note,
  subject,
  timeZone,
}: {
  by: SeededName;
  className: string;
  /** The official codes of the next classes, in order. */
  codes: readonly string[];
  key: string;
  note: string;
  subject: string;
  timeZone: string;
}): Promise<void> {
  const today = getIsoDay({ now: new Date(), timeZone });
  const classSubjectId = seededSubjectId(key, { name: className, subject });

  const plans = await readSharedLibrary((db) =>
    db.query.teachingPlans.findMany({ columns: { id: true, itemIds: true } }),
  );

  await workInSchool(seededId(key, "school"), async ({ db }) => {
    const { rules } = await readYear(db, seededId(key, "year"));

    const { meets, schoolClass } = await db.query.classSubjects
      .findFirst({ where: { id: classSubjectId }, with: { schoolClass: true } })
      .then(foundRow);

    const calendar = buildCalendar({ grade: schoolClass.gradeKeys[0] ?? "", rules });

    const days = Array.from({ length: 28 }, (_, index) =>
      addIsoDays({ day: today, days: index }),
    ).filter((date) => listMeetings({ calendar, date, meets, rules }).length > 0);

    const items = await db.query.curriculumItems.findMany({
      columns: { code: true, id: true },
      where: { code: { in: [...codes] } },
    });

    const planned = codes.flatMap((code, index) => {
      const item = items.find((one) => one.code === code);
      const planId = plans.find(({ itemIds }) => item && itemIds.includes(item.id))?.id ?? null;
      const day = days[index];

      return item && day
        ? [
            {
              classSubjectId,
              day: new Date(day),
              itemIds: [item.id],
              planId,
              plannedById: seededPersonId(key, by),
              seenPlanId: planId,
            },
          ]
        : [];
    });

    const last = await db.query.classSessions.findFirst({
      columns: { id: true },
      orderBy: { day: "desc" },
      where: { classSubjectId, state: "taught" },
    });

    if (planned.length > 0) {
      await db.insert(tables.classSessions).values(planned).onConflictDoNothing();
    }

    if (last) {
      await db
        .update(tables.classSessions)
        .set({ note })
        .where(eq(tables.classSessions.id, last.id))
        .returning({ id: tables.classSessions.id })
        .then(foundRow);
    }
  });
}
