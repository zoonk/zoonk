import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { getSkillNameRows, toIdKey } from "../../library/_utils/shared-rows";
import { defineSchoolRead } from "../access/define-school-capability";
import { showShown } from "../marks/plan-sharing";
import { listCameAfter } from "../marks/settle-test";
import { hasLessons } from "../plans/school-plan";
import { fitsCard } from "../room/room-set";
import { findSchoolPlace } from "../schools/school-place";
import { type GivenQuestion } from "../work/assignment-content";
import { listAskedItems } from "../work/class-place";
import { WAITING_ANSWERS, findWorkState } from "../work/given-rows";
import { getYoungestInClass, readClassToGive } from "../work/given-to";
import { isHeardAt } from "../work/old-enough";
import { showQuestion } from "../work/show-question";
import { findLatestTry } from "../work/work-decision";
import { isForCards } from "./for-cards";
import { limitDraft, readTest } from "./hold-test";
import { listAway } from "./list-away";
import { mayReadResults } from "./may-read-results";
import { showRound, toDays } from "./show-days";
import { showFound } from "./show-found";
import { fillSkillLists, findSkillLists } from "./skill-lists";
import { listBlanks, toTallied } from "./tallied-answer";
import {
  type QuestionTally,
  findMostMissed,
  listAsked,
  scoreStudent,
  tallyQuestion,
  tallySkills,
  weighFirst,
} from "./tally-test";
import { findCodesFrom, nameCodes } from "./test-codes";
import { findTestDays } from "./test-days";
import { testSchema } from "./test-schema";
import { listWhoCanTake, listWhoTakes } from "./who-takes";

/** Its own questions say so, or the class it's being made for. */
function isAskedByVoice({
  questions,
  youngest,
}: {
  questions: readonly GivenQuestion[];
  youngest: number | null;
}): boolean {
  return questions.some(({ heard }) => heard) || isHeardAt(youngest);
}

/** One question with what each of its choices got. */
function showTallied({
  tally: { blanks = 0, choices = [], of = 0, right = 0 } = {},
  ...asked
}: Parameters<typeof showFound>[0] & { tally: Partial<QuestionTally> | undefined }) {
  const { question, rules } = asked;

  const {
    context,
    image,
    question: text,
    visual,
  } = showQuestion({ choices: choices.map((_, place) => place), question });

  return {
    blanks,
    choices: choices.map((choice, place) => ({
      ...choice,
      picture: question.heard?.answers[place]?.picture ?? null,
    })),
    fitsCard: fitsCard(question),
    fixedAt: rules.fixed.find(({ questionId }) => questionId === question.id)?.at ?? null,
    found: showFound(asked),
    id: question.id,
    isHeard: question.heard !== undefined,
    itemId: question.itemId,
    language: question.language,
    of,
    right,
    skillId: question.skillId,
    support: { context, image, visual },
    text,
  };
}

/** A test, from its first draft to what its class answered. */
export const seeTest = defineSchoolRead({
  area: "work",
  complete: async (test) => {
    if (!test) {
      return null;
    }

    const { codesFrom: from, isFirst, questions, skills } = test;
    const asked = isFirst ? skills.map(({ skillId }) => ({ askId: null, skillId })) : [];

    const [names, codes, lists] = await Promise.all([
      getSkillNameRows(toIdKey(questions.map(({ skillId }) => skillId))),
      nameCodes({ asked, from }),
      fillSkillLists(test),
    ]);

    const skillNames = Object.fromEntries(names.map(({ id, name }) => [id, name]));

    return {
      ...test,
      lists,
      skillNames,
      skills: skills.map((skill, place) => ({
        ...skill,
        codes: codes[place] ?? [],
        name: skillNames[skill.skillId] ?? "",
      })),
    };
  },
  input: z.strictObject({ assignmentId: uuidSchema() }),
  name: "seeTest",
  output: testSchema.nullable(),
  run: async ({ actor, db, may, now, school, target, teaches }, { assignmentId }) => {
    const held = await readTest(db, assignmentId);
    const test = held && limitDraft(school, held);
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

    const { timeZone } = school;
    const mayRead = mayReadResults({ now, teaches, test: row, timeZone });
    const isOut = mayReadResults({ now, teaches: false, test: row, timeZone });
    const days = toDays({ mayRead, now, school, test });
    const triesOf = Map.groupBy(works, (work) => work.enrollmentId);

    /** Each student's latest try, which is the one that counts, and where they are with it. */
    const standings = new Map(
      students.map(({ enrollmentId }) => {
        const tries = triesOf.get(enrollmentId) ?? [];
        const state = findWorkState({ asked: row, now, tries });
        const isOver = mayRead && (state === "done" || state === "toCheck");
        return [enrollmentId, { isOver, state, work: findLatestTry(tries) }];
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
    const youngest = getYoungestInClass(given);
    const isHeard = isAskedByVoice({ questions, youngest });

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
      canBeFor: mayChange ? await listWhoCanTake({ db, now, school, test }) : null,
      classId,
      className: schoolClass.name,
      classSubjectId,
      codesFrom: findCodesFrom({ rules: given.rules, test }),
      exam: rules.exam,
      hasLessons: hasLessons(school.plan),
      isFirst: rules.isFirst,
      isForAll,
      isGiven,
      isHeard,
      isMine: row.givenById === actor.personId,
      languages: given.rules.languages,
      lists: findSkillLists({ tallies, test, yearRules: given.rules }),
      mayChange,
      mayCountLate: mayChange && may("see", "results"),
      mayShare: may("change", "marks") && !rules.isFirst && isOut,
      minutes: rules.minutes,
      missedId: findMostMissed({ questions, tallies })?.questionId ?? null,
      // Nobody holds up a card alone.
      offersCards:
        isForAll &&
        !isHeard &&
        findSchoolPlace(school).answerCards !== false &&
        // Its teacher can't take out what doesn't fit a card.
        (rules.round === null || isForCards(questions)),
      questions: questions.map((question, index) =>
        showTallied({ all, question, rules, students, tally: tallies[index] }),
      ),
      round: showRound({ rules, school }),
      schoolId: school.id,
      shown: row.resultsAt && showShown({ now, studentSeesAt: row.resultsAt }),
      skillNames: {},
      skills: tallySkills({ questions, tallies }).map(({ skillId, ...skill }) => {
        const ids = new Set(questions.flatMap((one) => (one.skillId === skillId ? [one.id] : [])));

        return {
          codes: [],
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
        const own = answers.filter((one) => one.enrollmentId === enrollmentId);
        const version = versions[variant ?? "A"] ?? [];

        return {
          cameAfter: cameAfter.has(enrollmentId),
          enrollmentId,
          fit: rules.fit[enrollmentId] ?? null,
          name,
          personId,
          score: isOver
            ? scoreStudent({
                answers: own,
                asked: listAsked({ answers: own, rules, version }),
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
      youngest,
    };
  },
  target: ({ assignmentId }) => ({ assignment: assignmentId }),
});
