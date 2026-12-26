import "server-only";
import { tables } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { workInSchool } from "../access/work-in-school";
import { SAEB } from "../curricula/sources/saeb";
import { readExamAsks } from "../library/exam-lists";
import { pickListed } from "../tests/pick-exam";
import { type TestRules } from "../tests/test-rules";
import { FIRST_VERSION } from "../work/assignment-content";
import { makeVersion } from "../work/make-version";
import { copyBankQuestions } from "../work/practice-questions";
import { toJson } from "../work/to-json";
import { writeExamQuestions } from "./exam-questions";
import { answerPractice } from "./seed-class-work";
import {
  type SeededName,
  seededClassId,
  seededId,
  seededPersonId,
  seededSubjectId,
} from "./seeded-ids";
import { type SeededSchool } from "./write-school";

const DAYS_AGO = 9;
/** The one of the class it's written for, which sits it this year. */
const GRADE = "9";
const MOST = 26;
const MINUTES = 50;
/** Every student misses some, and some questions are missed by more of them. */
const SPREAD = 11;
const STEP_BY_STUDENT = 7;
const STEP_BY_QUESTION = 4;
const MISSED = 3;

/** The questions a teacher's own draft would pick, each on the code of the exam it's asked for. */
async function writePaper() {
  const [bank, asks] = [
    await copyBankQuestions(await writeExamQuestions()),
    await readExamAsks({ framework: SAEB, gradeKey: GRADE, subjectKey: "math" }),
  ];

  const picked = pickListed({
    askedItemIds: new Set(),
    asks,
    candidates: bank.map(({ level, question: { itemId, skillId } }) => ({
      difficulty: level,
      id: itemId ?? "",
      skillId: skillId ?? "",
    })),
    questions: MOST,
  });

  const questions = picked.flatMap(({ askId, itemId }) =>
    bank.flatMap(({ question }) => (question.itemId === itemId ? [{ ...question, askId }] : [])),
  );

  return {
    questions,
    rules: {
      exam: {
        examBlueprintId: null,
        framework: SAEB,
        gradeKey: GRADE,
        name: "Saeb",
        questions: MOST,
      },
      minutes: MINUTES,
    } satisfies Partial<TestRules>,
  };
}

/** A test shaped like the exam this class sits this year, taken and read last week. */
export async function seedExam({
  className,
  school: { classes, key },
  teacher,
}: {
  className: string;
  school: SeededSchool;
  teacher: SeededName;
}): Promise<void> {
  const { questions, rules } = await writePaper();
  const assignmentId = seededId(key, "assignment", className, "exam");
  const classId = seededClassId(key, className);
  const teacherId = seededPersonId(key, teacher);
  const takenAt = new Date(Date.now() - DAYS_AGO * MS_PER_DAY);

  await workInSchool(seededId(key, "school"), async ({ db, school }) => {
    await db
      .insert(tables.assignments)
      .values({
        classId,
        classSubjectId: seededSubjectId(key, { name: className, subject: "math" }),
        content: toJson({
          questions,
          versions: {
            [FIRST_VERSION]: makeVersion({ assignmentId, letter: FIRST_VERSION, questions }),
          },
        }),
        createdAt: takenAt,
        dueAt: takenAt,
        givenById: teacherId,
        id: assignmentId,
        kind: "test",
        rules: toJson(rules),
        title: "Saeb",
      })
      .onConflictDoNothing();

    await answerPractice({
      assignmentId,
      classId,
      db,
      isRight: ({ question, student }) =>
        (student * STEP_BY_STUDENT + question * STEP_BY_QUESTION) % SPREAD >=
        MISSED + (question % 4),
      key,
      students: classes.find(({ name }) => name === className)?.students ?? [],
      teacherId,
      timeZone: school.timeZone,
    });
  });
}
