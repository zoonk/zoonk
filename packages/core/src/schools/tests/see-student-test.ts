import "server-only";
import { MS_PER_MINUTE } from "@zoonk/utils/date";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { getSkillNameRows, toIdKey } from "../../library/_utils/shared-rows";
import { defineSchoolRead } from "../access/define-school-capability";
import { listClassmates } from "../attendance/expected-students";
import { shownNameSchema } from "../day/see-class";
import { skillCodeSchema } from "../library/skill-codes";
import { yearRulesSchema } from "../places/year-schema";
import { WAITING_ANSWERS, findWorkState } from "../work/given-rows";
import { countChoices } from "../work/question-choices";
import { showQuestion } from "../work/show-question";
import { findLatestTry } from "../work/work-decision";
import { askedSkillSchema, withSkillNames } from "./by-skill";
import { readTest } from "./hold-test";
import { mayReadResults } from "./may-read-results";
import { toTallied } from "./tallied-answer";
import { listAsked, scoreStudent, tallyQuestion } from "./tally-test";
import { readClock } from "./test-clock";
import { codesFromSchema, findCodesFrom, nameCodes } from "./test-codes";

const sheetRowSchema = z.object({
  /** The official exam's own code it was picked for. */
  askId: z.string().nullable(),
  /** The choice their bubble says, in the order their version shows. Null for a blank or for words. */
  choice: z.int().nullable(),
  choices: z.array(z.string().nullable()),
  /** What it asks by an official list. */
  codes: z.array(skillCodeSchema),
  /** What code or their teacher said of it. */
  isRight: z.boolean().nullable(),
  /** Its place on their own paper, from 1. */
  number: z.int(),
  /** What it's worth. */
  outOf: z.number(),
  points: z.number().nullable(),
  questionId: z.string(),
  /** Where the right one is in their version. */
  right: z.int().nullable(),
  skill: askedSkillSchema,
  text: z.string(),
});

const studentSheetSchema = z.object({
  codesFrom: codesFromSchema,
  /** A phone read it from paper, so a person can say it was read wrong. */
  isPaper: z.boolean(),
  name: shownNameSchema,
  rows: z.array(sheetRowSchema),
  score: z.object({ got: z.number(), of: z.number(), waiting: z.int() }),
  /** How long their screen was gone in all, which the clock gave back. */
  wasGoneMinutes: z.int(),
});

export type StudentSheet = z.output<typeof studentSheetSchema>;

/** One student's test once it's over, in the order their own version asked it, for whoever holds the paper beside it. */
export const seeStudentTest = defineSchoolRead({
  area: "work",
  complete: async (sheet) => {
    if (!sheet) {
      return null;
    }

    const { codesFrom: from, rows } = sheet;
    const asked = rows.map(({ askId, skill }) => ({ askId, skillId: skill?.id ?? null }));

    const [names, codes] = await Promise.all([
      getSkillNameRows(toIdKey(asked.map(({ skillId }) => skillId))),
      nameCodes({ asked, from }),
    ]);

    const coded = rows.map((row, place) => ({ ...row, codes: codes[place] ?? [] }));
    return { ...sheet, rows: withSkillNames(coded, names) };
  },
  input: z.strictObject({ assignmentId: uuidSchema(), enrollmentId: uuidSchema() }),
  name: "seeStudentTest",
  output: studentSheetSchema.nullable(),
  run: async ({ db, now, school, target, teaches }, { assignmentId, enrollmentId }) => {
    const test = await readTest(db, assignmentId);

    const tries = await db.query.works.findMany({
      extras: WAITING_ANSWERS,
      where: { assignmentId, enrollmentId },
      with: { answers: { where: { round: 1 } } },
    });

    const [student] = await listClassmates({
      db,
      school,
      where: { classId: target.classId ?? "", id: { in: [enrollmentId] } },
    });

    const work = findLatestTry(tries);

    if (!test || !work || !student) {
      return null;
    }

    const state = findWorkState({ asked: test.row, now, tries });

    const { timeZone } = school;
    const mayRead = mayReadResults({ now, teaches, test: test.row, timeZone });

    // One still answering can change any of it.
    if (!mayRead || (state !== "done" && state !== "toCheck")) {
      return null;
    }

    const { questions, versions } = test.content;
    const tallied = work.answers.map((answer) => toTallied(enrollmentId, answer));

    const asked = listAsked({
      answers: tallied,
      rules: test.rules,
      version: versions[work.variant ?? "A"] ?? [],
    });

    return {
      codesFrom: findCodesFrom({
        rules: yearRulesSchema.parse(test.row.classSubject.schoolClass.year.rules),
        test,
      }),
      isPaper: work.answers.some(({ via }) => via === "sheet"),
      name: student.name,
      rows: asked.flatMap(({ choices, questionId }, place) => {
        const question = questions.find(({ id }) => id === questionId);
        const answer = tallied.find((one) => one.questionId === questionId);

        if (!question) {
          return [];
        }

        const tally = tallyQuestion(question, []);
        const isChoice = countChoices(question) > 0;
        const picked = answer?.picked ?? null;
        const isKnown = answer?.verdict === "right" || answer?.verdict === "wrong";

        return [
          {
            askId: question.askId ?? null,
            choice: picked === null ? null : choices.indexOf(picked),
            choices: isChoice ? choices.map((index) => tally.choices[index]?.text ?? null) : [],
            codes: [],
            isRight: isKnown ? answer.verdict === "right" : null,
            number: place + 1,
            outOf: question.points,
            points: answer?.points ?? (question.everyoneGetsPoints ? question.points : null),
            questionId,
            right: isChoice ? choices.findIndex((index) => tally.choices[index]?.isRight) : null,
            skill: question.skillId ? { id: question.skillId, name: "" } : null,
            text: showQuestion({ choices, question }).question,
          },
        ];
      }),
      score: scoreStudent({ answers: tallied, asked, questions }),
      wasGoneMinutes: Math.round(readClock(work).awayMs / MS_PER_MINUTE),
    };
  },
  target: ({ assignmentId }) => ({ assignment: assignmentId }),
});
