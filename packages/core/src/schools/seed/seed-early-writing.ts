import "server-only";
import { tables } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { workInSchool } from "../access/work-in-school";
import { findPlace } from "../places/find-place";
import { toJson } from "../work/to-json";
import { findStages } from "../writing/early-writing";
import {
  type SeededName,
  seededClassId,
  seededEnrollmentId,
  seededId,
  seededPersonId,
  seededSubjectId,
} from "./seeded-ids";
import { type SeededSchool } from "./write-school";

type Checked = {
  className: string;
  school: SeededSchool;
  /** How many of the checks their families were shown, the first ones first. */
  shown: number;
  subject: string;
  teacher: SeededName;
};

const DAYS_AGO = [96, 47, 2];

/** The stage of each child in turn at each check, from 0. A null is a page that never came. */
const ROADS = [
  [0, 1, 2],
  [1, 2, 3],
  [0, 0, 1],
  [2, 2, 3],
  [0, 1, 1],
  [1, 1, 2],
  [0, 0, 0],
  [2, 3, 3],
  [1, 2, 2],
  [null, 1, 2],
  [0, 1, 2],
  [1, 1, null],
] as const;

/** Three checks of how a class writes, over a few months. */
export async function seedEarlyWriting(classes: readonly Checked[]): Promise<void> {
  await Promise.all(
    classes.map(({ className, school, shown, subject, teacher }) =>
      workInSchool(seededId(school.key, "school"), async ({ db }) => {
        const { key } = school;
        const place = findPlace({ code: school.place });
        const [language = "en"] = place.languages;
        const found = findStages({ language, place });
        const students = school.classes.find(({ name }) => name === className)?.students ?? [];

        if (!found) {
          return;
        }

        for (const [nth, daysAgo] of DAYS_AGO.entries()) {
          const at = new Date(Date.now() - daysAgo * MS_PER_DAY);
          const id = seededId(key, "assignment", className, "early writing", String(nth));

          const point = { ...found, code: null, criterion: "", description: "", id, steps: null };
          const of = { assignmentId: id, classId: seededClassId(key, className) };

          // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
          await db
            .insert(tables.assignments)
            .values({
              classId: of.classId,
              classSubjectId: seededSubjectId(key, { name: className, subject }),
              content: toJson({ language, prompt: "", rubric: [point] }),
              createdAt: at,
              id,
              kind: "writing",
            })
            .onConflictDoNothing();

          const works = students.flatMap((who, index) => {
            const stage = ROADS[index % ROADS.length]?.[nth] ?? null;

            return stage === null
              ? []
              : [
                  {
                    ...of,
                    decision: toJson({
                      again: false,
                      byId: seededPersonId(key, teacher),
                      points: [{ id, level: stage + 1, reason: "", span: null }],
                    }),
                    enrollmentId: seededEnrollmentId(key, who),
                    finishedAt: at,
                    id: seededId(key, "work", id, ...who),
                    personId: seededPersonId(key, who),
                    sentAt: nth < shown ? at : null,
                    startedAt: at,
                    state: "finished" as const,
                  },
                ];
          });

          // oxlint-disable-next-line no-await-in-loop -- The same.
          await db.insert(tables.works).values(works).onConflictDoNothing();
        }
      }),
    ),
  );
}
