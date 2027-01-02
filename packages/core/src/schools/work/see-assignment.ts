import "server-only";
import { type Assignment, type SchoolYear, foundRow } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolRead } from "../access/define-school-capability";
import { getSchoolDay } from "../access/school-day";
import { type SchoolFacts } from "../access/school-facts";
import { AWAY_MEANINGS } from "../attendance/away";
import { inClassNow, listClassmates } from "../attendance/expected-students";
import { nameCourse } from "../classes/name-courses";
import { readWorkColumns } from "../marks/work-columns";
import { yearRulesSchema } from "../places/year-schema";
import { hasLessons } from "../plans/school-plan";
import { type May } from "../roles/role-rules";
import { tallyRoom } from "../room/tally-room";
import { listRoundTakers } from "../rounds/round-takers";
import { mayReadResults } from "../tests/may-read-results";
import { isTryOver } from "../tests/test-clock";
import { hasDueDay } from "./change-due-day";
import { assignmentSchema } from "./class-work-schema";
import { readDueDays } from "./due-days";
import { findStuck } from "./find-stuck";
import { listGivenQuestions } from "./given-questions";
import { WORK_STATE_FIELDS, findWorkState, listQuestionTexts, toSchoolDay } from "./given-rows";
import { readHandInTask } from "./hand-in-task";
import { nameLessons } from "./name-lessons";
import { findLatestTry, findReadTry } from "./work-decision";

/** In the middle of a test, or before it may be read, what they said is nobody's to read. */
function hideAnswers<
  Work extends Parameters<typeof isTryOver>[0]["work"] & { answers: unknown[] },
>({
  mayRead,
  now,
  row: { dueAt, kind },
  works,
}: {
  mayRead: boolean;
  now: Date;
  row: Pick<Assignment, "dueAt" | "kind">;
  works: readonly Work[];
}): Work[] {
  return works.map((work) =>
    mayRead && (kind !== "test" || isTryOver({ closesAt: dueAt, now, work }))
      ? work
      : { ...work, answers: [] },
  );
}

function findSkillOf({ content, questionId }: { content: unknown; questionId: string }) {
  const skillId = listGivenQuestions(content).find(({ id }) => id === questionId)?.skillId;
  return typeof skillId === "string" ? skillId : null;
}

/** Whoever is listed under what was given. Null when it's the whole class. */
function findOwers({
  row: { enrollmentIds, kind, roundTestId },
  takers,
  works,
}: {
  row: Pick<Assignment, "enrollmentIds" | "kind" | "roundTestId">;
  /** Only for a test many classes take. */
  takers: ReadonlySet<string> | undefined;
  works: readonly { enrollmentId: string }[];
}): ReadonlySet<string> | null {
  // Whoever showed no card owes nothing, so only who answered is here.
  if (kind === "quickCheck") {
    return new Set(works.map(({ enrollmentId }) => enrollmentId));
  }

  if (roundTestId) {
    return takers ?? new Set();
  }

  return enrollmentIds.length > 0 ? new Set(enrollmentIds) : null;
}

/** A lesson for the whole class, which it can also go through on its board. */
function mayGoTogether({
  may,
  row: { enrollmentIds, lessonId },
  school,
  year,
}: {
  may: May;
  row: Pick<Assignment, "enrollmentIds" | "lessonId">;
  school: Pick<SchoolFacts, "plan">;
  year: Pick<SchoolYear, "state">;
}): boolean {
  const isForAll = lessonId !== null && enrollmentIds.length === 0;
  const isOpen = year.state === "open" && hasLessons(school.plan);
  return isForAll && isOpen && may("change", "teaching");
}

const NOT_HANDED_IN = { prompt: null, textKind: null, texts: [] };

/** One thing that was given: who did it, where they got stuck and what waits to be read. */
export const seeAssignment = defineSchoolRead({
  area: "work",
  complete: async (seen) => {
    const [named, [lesson]] = await Promise.all([nameCourse(seen), nameLessons([seen])]);
    return { ...named, picture: lesson?.picture ?? null, title: lesson?.title ?? "" };
  },
  input: z.strictObject({ assignmentId: uuidSchema() }),
  name: "seeAssignment",
  output: assignmentSchema,
  run: async ({ db, may, now, school, teaches }, { assignmentId }) => {
    const {
      classSubject,
      works: every,
      ...row
    } = await db.query.assignments
      .findFirst({
        where: { id: assignmentId },
        with: {
          classSubject: { with: { schoolClass: { with: { year: true } } } },
          works: {
            ...WORK_STATE_FIELDS,
            columns: { ...WORK_STATE_FIELDS.columns, id: true, personId: true },
            with: {
              answers: {
                columns: { answer: true, questionKey: true, verdict: true },
                where: { round: 1 },
              },
            },
          },
        },
      })
      .then(foundRow);

    const { timeZone } = school;
    const mayRead = mayReadResults({ now, teaches, test: row, timeZone });
    const works = hideAnswers({ mayRead, now, row, works: every });

    const { schoolClass, subjectKey } = classSubject;
    const { year } = schoolClass;
    const rules = yearRulesSchema.parse(year.rules);
    const givenDay = getSchoolDay({ now: row.createdAt, timeZone: school.timeZone });
    const today = toSchoolDay(now, school.timeZone);

    const inClass = await listClassmates({
      db,
      school,
      where: inClassNow({ classId: row.classId, now, timeZone: school.timeZone, year }),
    });

    const takers = await listRoundTakers(db, row.roundTestId ? [assignmentId] : []);

    const roll = { day: { eq: givenDay } };

    const away = await db.query.attendanceMarks.findMany({
      columns: { enrollmentId: true },
      where: { classId: row.classId, meaning: { in: [...AWAY_MEANINGS] }, roll },
    });

    const task = await readHandInTask(db, assignmentId);
    const { prompt, textKind, texts: toReadFirst } = task ?? NOT_HANDED_IN;
    const texts = listQuestionTexts(row);

    const isYearOpen = year.state === "open";
    const mayCheck = may("change", "work") && isYearOpen;

    const { isGraded, titles } = await readWorkColumns(db, assignmentId);
    const mayFree = !isGraded && (titles.length === 0 || may("change", "marks"));
    const isRoom = row.kind === "quickCheck";
    const owers = findOwers({ row, takers: takers.get(assignmentId), works });

    return {
      asked: isRoom
        ? tallyRoom({ answers: works.flatMap(({ answers }) => answers), room: row })
        : [],
      canTakeBack: mayCheck && row.givenById !== null && works.length === 0 && mayFree,
      classId: row.classId,
      className: schoolClass.name,
      classSubjectId: row.classSubjectId,
      days:
        mayCheck && hasDueDay(row)
          ? readDueDays({ gradeKeys: schoolClass.gradeKeys, rules, today })
          : null,
      dueOn: row.dueAt && toSchoolDay(row.dueAt, school.timeZone),
      givenOn: toSchoolDay(row.createdAt, school.timeZone),
      id: row.id,
      kind: row.kind,
      languages: rules.languages,
      lessonId: row.lessonId,
      mayCheck,
      mayHandInFor: mayCheck && task !== null,
      mayShow: mayGoTogether({ may, row, school, year }),
      picture: null,
      prompt,
      stuck: findStuck({ texts, works }).map((one) => ({
        ...one,
        skillId: findSkillOf({ content: row.content, questionId: one.id }),
      })),
      students: inClass
        .filter(({ enrollmentId }) => owers?.has(enrollmentId) ?? true)
        .map(({ enrollmentId, name, personId }) => {
          const tries = works.filter((work) => work.enrollmentId === enrollmentId);
          const latest = row.kind === "test" ? findLatestTry(tries) : findReadTry(tries);
          const state = findWorkState({ asked: row, now, tries });

          const count = (verdict: string) =>
            latest?.answers.filter((answer) => answer.verdict === verdict).length ?? 0;

          return {
            enrollmentId,
            name,
            personId,
            right: count("right"),
            state,
            wasAway:
              (state === "notYet" || state === "started") &&
              away.some((mark) => mark.enrollmentId === enrollmentId),
            workId: latest?.id ?? null,
            wrong: count("wrong"),
          };
        }),
      subjectKey,
      subjectName: rules.subjects.find(({ key }) => key === subjectKey)?.name ?? { en: subjectKey },
      textKind,
      texts: toReadFirst,
      title: row.title ?? "",
      today,
    };
  },
  target: ({ assignmentId }) => ({ assignment: assignmentId }),
});
