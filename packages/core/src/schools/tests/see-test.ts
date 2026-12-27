import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { getSkillNameRows, toIdKey } from "../../library/_utils/shared-rows";
import { defineSchoolRead } from "../access/define-school-capability";
import { type SchoolFacts } from "../access/school-facts";
import { shaped } from "../access/shaped";
import { shownNameSchema } from "../day/see-class";
import { showShown, shownSchema } from "../marks/plan-sharing";
import { listCameAfter } from "../marks/settle-test";
import { fitsCard } from "../room/room-set";
import { findSchoolPlace } from "../schools/school-place";
import { listAskedItems } from "../work/class-place";
import { WAITING_ANSWERS, WORK_STATES, findWorkState, toSchoolDay } from "../work/given-rows";
import { getYoungestInClass, readClassToGive } from "../work/given-to";
import { showQuestion } from "../work/show-question";
import { findLatestTry } from "../work/work-decision";
import { isForCards } from "./for-cards";
import { type ReadTest, readTest } from "./hold-test";
import { keepsResults } from "./keeps-results";
import { listAway } from "./list-away";
import { mayReadResults } from "./may-read-results";
import { showFound } from "./show-found";
import { fillSkillLists, findSkillLists, skillListSchema } from "./skill-lists";
import { listBlanks, toTallied } from "./tallied-answer";
import { findMostMissed, scoreStudent, tallyQuestion, tallySkills, weighFirst } from "./tally-test";
import { findTestDays } from "./test-days";
import { TEST_WAYS, type TestRules, isKeptByOffice, madeFromExamSchema } from "./test-rules";
import { listWhoTakes } from "./who-takes";

const choiceTallySchema = z.object({
  count: z.int(),
  isRight: z.boolean(),
  /** Null for true and false, whose words are the app's. */
  text: z.string().nullable(),
});

const questionSchema = z.object({
  /** Empty for one answered in writing. */
  choices: z.array(choiceTallySchema),
  /** A card can answer it. */
  fitsCard: z.boolean(),
  /** When its key was found wrong and everyone got its points. */
  fixedAt: z.iso.datetime().nullable(),
  /** We found its key wrong once the term was closed: the right one, and whose score would move. */
  found: z.object({ moves: z.array(z.string()), right: z.int().nullable() }).nullable(),
  id: z.string(),
  itemId: z.string().nullable(),
  language: z.string(),
  /** How many answered. */
  of: z.int(),
  right: z.int(),
  skillId: z.string().nullable(),
  /** What it's asked with, such as the text above it. */
  support: shaped("QuestionSupport"),
  text: z.string(),
});

const levelSchema = z.object({ level: z.enum(["empty", "full", "half"]), personId: z.string() });

const skillSchema = z.object({
  name: z.string(),
  of: z.int(),
  right: z.int(),
  skillId: z.string(),
  /** What each student who answered brings of it. */
  students: z.array(levelSchema),
});

const testSchema = z.object({
  askedItemIds: z.array(z.string()),
  classId: z.string(),
  className: z.string(),
  classSubjectId: z.string(),
  /** Null for any day. */
  day: z.iso.date().nullable(),
  /** The official exam it was drafted from. */
  exam: madeFromExamSchema.nullable(),
  /** The first day it could be: today, or when whoever takes it alone comes. */
  firstDay: z.iso.date(),
  isFirst: z.boolean(),
  /** False for one that a few students take alone, such as somebody new. */
  isForAll: z.boolean(),
  isGiven: z.boolean(),
  /** Whoever is asking gave it, so it's theirs to give another class. */
  isMine: z.boolean(),
  /** On screens, given and not closed yet, so somebody could still take it. */
  isOpen: z.boolean(),
  /** Whoever is asking reads no answer or score of it yet: it's still open, or other classes still have to sit it. */
  keepsResults: z.boolean(),
  languages: z.array(z.string()),
  /** The last day of one that stays open after its first. Null for any other. */
  lastDay: z.iso.date().nullable(),
  /** The same results by official lists. When it was made from an exam, that exam's goes first. */
  lists: z.array(skillListSchema),
  mayChange: z.boolean(),
  /** Whether this person may count what came in after a term closed. */
  mayCountLate: z.boolean(),
  mayShare: z.boolean(),
  minutes: z.int().nullable(),
  missedId: z.string().nullable(),
  /** The next day this subject has class for them. Today isn't: paper is printed ahead. */
  nextDay: z.iso.date().nullable(),
  offersCards: z.boolean(),
  questions: z.array(questionSchema),
  /**
   * Set for a class's copy of a test many classes take: what it asks is its office's, and its teacher picks how and
   * on which of these days.
   */
  round: z
    .object({
      firstDay: z.iso.date(),
      /** It's still this school's own or its town's, so a wrong key is theirs to put right. */
      isKept: z.boolean(),
      lastDay: z.iso.date(),
      /** The questions this class already told them about. */
      toldIds: z.array(z.string()),
    })
    .nullable(),
  schoolId: z.string(),
  /** When students and then families see what they got. Null until its teacher shares it. */
  shown: shownSchema.nullable(),
  /** By skill, for its questions. */
  skillNames: z.record(z.string(), z.string()),
  skills: z.array(skillSchema),
  students: z.array(
    z.object({
      /** Their score came in after their term closed, so it isn't in it until somebody counts it. */
      cameAfter: z.boolean(),
      enrollmentId: z.string(),
      fit: z.object({ isLarge: z.boolean(), isShort: z.boolean() }).nullable(),
      name: shownNameSchema,
      personId: z.string(),
      /** Null before anything of theirs is here. */
      score: z.object({ got: z.number(), of: z.number(), waiting: z.int() }).nullable(),
      state: z.enum(WORK_STATES),
      variant: z.string().nullable(),
      wasAway: z.boolean(),
      workId: z.string().nullable(),
    }),
  ),
  timeZone: z.string(),
  title: z.string(),
  today: z.iso.date(),
  tries: z.int(),
  versions: z.int(),
  way: z.enum(TEST_WAYS),
  /** The youngest of the class, whom each question must suit. */
  youngest: z.int().nullable(),
});

export type SeenTest = z.output<typeof testSchema>;

/** When it opens and closes, as its page says it. */
function toDays({
  mayRead,
  now,
  school: { timeZone },
  test: { isGiven, row, rules },
}: {
  /** Whoever is asking teaches this class, or every class has sat it. */
  mayRead: boolean;
  now: Date;
  school: Pick<SchoolFacts, "timeZone">;
  test: ReadTest;
}) {
  const { dueAt, opensAt } = row;

  return {
    day: opensAt && toSchoolDay(opensAt, timeZone),
    isOpen: isGiven && rules.way === "screens" && !(dueAt && dueAt <= now),
    keepsResults: !mayRead || keepsResults(row, now),
    lastDay: rules.isOverDays && dueAt ? toSchoolDay(dueAt, timeZone) : null,
  };
}

function showRound({ rules, school }: { rules: TestRules; school: SchoolFacts }) {
  const { round, window } = rules;

  return (
    round &&
    window && {
      ...window,
      isKept: isKeptByOffice({ rules, school }),
      toldIds: round.saysWrong.map(({ questionId }) => questionId),
    }
  );
}

/** A test, from its first draft to what its class answered. */
export const seeTest = defineSchoolRead({
  area: "work",
  complete: async (test) => {
    if (!test) {
      return null;
    }

    const names = await getSkillNameRows(toIdKey(test.questions.map(({ skillId }) => skillId)));
    const skillNames = Object.fromEntries(names.map(({ id, name }) => [id, name]));

    return {
      ...test,
      lists: await fillSkillLists(test),
      skillNames,
      skills: test.skills.map((skill) => ({ ...skill, name: skillNames[skill.skillId] ?? "" })),
    };
  },
  input: z.strictObject({ assignmentId: uuidSchema() }),
  name: "seeTest",
  output: testSchema.nullable(),
  run: async ({ actor, db, may, now, school, target, teaches }, { assignmentId }) => {
    const test = await readTest(db, assignmentId);
    const { classId, classSubjectId } = target;

    if (!test || !classId || !classSubjectId) {
      return null;
    }

    const { content, isGiven, row, rules } = test;
    const { year, ...schoolClass } = row.classSubject.schoolClass;
    const given = await readClassToGive({ classId, db, now, school });
    const students = await listWhoTakes({ db, now, school, test });

    const works = await db.query.works.findMany({
      extras: WAITING_ANSWERS,
      where: { assignmentId },
      with: { answers: { where: { round: 1 } } },
    });

    const isOut = mayReadResults({ now, rules, teaches: false, timeZone: school.timeZone });
    const days = toDays({ mayRead: teaches || isOut, now, school, test });
    const triesOf = Map.groupBy(works, (work) => work.enrollmentId);

    /** Each student's latest try, which is the one that counts, and where they are with it. */
    const standings = new Map(
      students.map(({ enrollmentId }) => {
        const tries = triesOf.get(enrollmentId) ?? [];
        const state = findWorkState({ asked: row, now, tries });
        const isOver = state === "done" || state === "toCheck";

        return [
          enrollmentId,
          { isOver: isOver && !days.keepsResults, state, work: findLatestTry(tries) },
        ];
      }),
    );

    // One still answering can change any of it.
    const findEnded = (enrollmentId: string) => {
      const { isOver = false, work = null } = standings.get(enrollmentId) ?? {};
      return isOver ? work : null;
    };

    const isForAll = row.enrollmentIds.length === 0;
    const cameAfter = await listCameAfter({ assignmentId, db, now, school });
    const mayChange = may("change", "work") && year.state === "open";

    const { questions, versions } = content;

    const answers = students.flatMap(
      ({ enrollmentId }) =>
        findEnded(enrollmentId)?.answers.map((answer) => toTallied(enrollmentId, answer)) ?? [],
    );

    // The year's first test asks each student only some of it on a screen.
    const all = rules.isFirst
      ? answers
      : [
          ...answers,
          ...students.flatMap(({ enrollmentId }) =>
            listBlanks({ answers, versions, work: findEnded(enrollmentId) }),
          ),
        ];

    const tallies = questions.map((question) => tallyQuestion(question, all));
    const isAway = await listAway({ classId, db, school, test });

    return {
      ...(await findTestDays({ db, given, row })),
      ...days,
      askedItemIds: isGiven ? [] : await listAskedItems({ classSubjectId, db }),
      classId,
      className: schoolClass.name,
      classSubjectId,
      exam: rules.exam,
      isFirst: rules.isFirst,
      isForAll,
      isGiven,
      isMine: row.givenById === actor.personId,
      languages: given.rules.languages,
      lists: findSkillLists({ tallies, test, yearRules: given.rules }),
      mayChange,
      mayCountLate: mayChange && may("see", "results"),
      mayShare: may("change", "marks") && !rules.isFirst && isOut && !days.keepsResults,
      minutes: rules.minutes,
      missedId: findMostMissed({ questions, tallies })?.questionId ?? null,
      // Nobody holds up a card alone.
      offersCards:
        isForAll &&
        findSchoolPlace(school).answerCards !== false &&
        // Its teacher can't take out what doesn't fit a card.
        (rules.round === null || isForCards(questions)),
      questions: questions.map((question, index) => {
        const { choices = [], of = 0, right = 0 } = tallies[index] ?? {};

        const {
          context,
          image,
          question: text,
          visual,
        } = showQuestion({ choices: choices.map((_, place) => place), question });

        return {
          choices,
          fitsCard: fitsCard(question),
          fixedAt: rules.fixed.find(({ questionId }) => questionId === question.id)?.at ?? null,
          found: showFound({ all, question, rules, students }),
          id: question.id,
          itemId: question.itemId,
          language: question.language,
          of,
          right,
          skillId: question.skillId,
          support: { context, image, visual },
          text,
        };
      }),
      round: showRound({ rules, school }),
      schoolId: school.id,
      shown: row.resultsAt && showShown({ now, studentSeesAt: row.resultsAt }),
      skillNames: {},
      skills: tallySkills({ questions, tallies }).map(({ skillId, ...skill }) => {
        const ids = new Set(questions.flatMap((one) => (one.skillId === skillId ? [one.id] : [])));

        return {
          name: "",
          ...skill,
          skillId,
          students: students.flatMap(({ enrollmentId, personId }) => {
            const own = all.filter(
              (one) => one.enrollmentId === enrollmentId && ids.has(one.questionId),
            );

            return own.length > 0 ? [{ level: weighFirst(own), personId }] : [];
          }),
        };
      }),
      students: students.map(({ enrollmentId, name, personId }) => {
        const { isOver = false, state = "notYet", work = null } = standings.get(enrollmentId) ?? {};
        const sheet = rules.sheets.find((one) => one.enrollmentId === enrollmentId);
        const variant = work?.variant ?? sheet?.variant ?? null;

        return {
          cameAfter: cameAfter.has(enrollmentId),
          enrollmentId,
          fit: rules.fit[enrollmentId] ?? null,
          name,
          personId,
          score: isOver
            ? scoreStudent({
                answers: answers.filter((one) => one.enrollmentId === enrollmentId),
                asked: (versions[variant ?? "A"] ?? []).map(({ questionId }) => questionId),
                questions,
              })
            : null,
          state,
          variant,
          wasAway: !work && isAway.has(enrollmentId),
          workId: work?.id ?? null,
        };
      }),
      timeZone: school.timeZone,
      title: row.title ?? "",
      today: given.today,
      tries: rules.tries,
      versions: rules.versions,
      way: rules.way,
      youngest: getYoungestInClass(given),
    };
  },
  target: ({ assignmentId }) => ({ assignment: assignmentId }),
});
