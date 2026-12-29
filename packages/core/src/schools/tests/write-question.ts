import "server-only";
import {
  type WrittenTestQuestion,
  writeTestQuestion,
} from "@zoonk/ai/tasks/schools/write-test-question";
import { eq, foundRow, tables } from "@zoonk/db";
import { type ContentStage } from "@zoonk/db/enums";
import { replaceEmDashes } from "@zoonk/utils/em-dashes";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { checkItemKeys } from "../../library/items/check-item-keys";
import { readTestSkill } from "../../library/items/practice-bank";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { changeSchool } from "../access/run-school-capability";
import { type SchoolAnswer } from "../access/school-answer";
import { isAiToolOn } from "../ai/ai-tools";
import { askAboutContent } from "../ai/ask-about-content";
import { readName } from "../places/read-name";
import { listQuestionTexts } from "../work/given-rows";
import { getYoungestInClass, readClassToGive } from "../work/given-to";
import { STAGES, isOldEnough } from "../work/old-enough";
import { toJson } from "../work/to-json";
import { holdDraftTest } from "./hold-test";
import { type OwnQuestion } from "./own-question";
import { MOST_WRITTEN, type TestRules } from "./test-rules";

const OPTIONS = 4;

const askedSchema = z.object({
  asked: z.array(z.string()),
  country: z.string(),
  grade: z.string(),
  schoolId: uuidSchema(),
  stage: z.custom<ContentStage | null>(),
});

/**
 * Takes one of the few questions a model writes for a test. It's taken before the model is asked, so two
 * presses at once are two, and one that came out wrong was still one.
 */
export const askForQuestion = defineSchoolChange({
  area: "work",
  input: z.strictObject({ assignmentId: uuidSchema(), skillId: uuidSchema() }),
  isPassing: true,
  load: ({ skillId }) => readTestSkill(skillId),
  name: "askForQuestion",
  needsLessons: true,
  output: askedSchema,
  run: async ({ db, loaded: skill, now, school, target }, { assignmentId, skillId }) => {
    const { content, row, rules } = await holdDraftTest({ db, school }, assignmentId);

    if (!isAiToolOn(school, "plansAndTests")) {
      return refuse("aiOff");
    }

    if (rules.written >= MOST_WRITTEN) {
      return refuse("enoughWritten");
    }

    const given = await readClassToGive({ classId: target.classId ?? "", db, now, school });
    const age = getYoungestInClass(given);
    const stage = STAGES.find((one) => age !== null && isOldEnough({ age, stage: one }));
    const [gradeKey] = given.schoolClass.gradeKeys;

    const grade = given.rules.stages
      .flatMap(({ grades }) => grades)
      .find(({ key }) => key === gradeKey);

    // A question somebody has to read is no question for a child who doesn't read yet.
    if (!skill || !grade || stage === undefined || stage === "firstReaders") {
      return refuse("notWritten");
    }

    foundRow(
      await db
        .update(tables.assignments)
        .set({ rules: toJson({ ...rules, written: rules.written + 1 } satisfies TestRules) })
        .where(eq(tables.assignments.id, assignmentId))
        .returning({ id: tables.assignments.id }),
    );

    const texts = listQuestionTexts(row);
    const { language } = skill;
    const [country = school.place] = school.place.split("-", 1);

    return {
      after: {},
      before: null,
      output: {
        asked: content.questions.flatMap((question) =>
          question.skillId === skillId ? (texts.get(question.id) ?? []) : [],
        ),
        country,
        grade: readName({ language, languages: given.rules.languages, name: grade.name }),
        schoolId: school.id,
        stage,
      },
    };
  },
  target: ({ assignmentId }) => ({ assignment: assignmentId }),
});

/** Null for one that isn't a question with one right answer among four different ones. */
function toItem({ options, question }: WrittenTestQuestion) {
  const texts = new Set(options.map(({ text }) => text.trim().toLowerCase()));

  if (
    texts.size !== OPTIONS ||
    options.length !== OPTIONS ||
    options.filter(({ isRight }) => isRight).length !== 1
  ) {
    return null;
  }

  return {
    context: null,
    difficulty: "medium" as const,
    fixedOrder: false,
    format: "multipleChoice" as const,
    image: null,
    options: options.map(({ isRight, mistake, text }) => ({
      isCorrect: isRight,
      misconception: mistake,
      // The library's checks want one on each answer. In a test nobody reads it.
      reason: mistake ?? text,
      text: replaceEmDashes(text.trim()),
    })),
    question: replaceEmDashes(question.trim()),
    visual: null,
  };
}

const NOT_WRITTEN = { reason: "notWritten", status: "refused" } as const;

/**
 * A question a model wrote for a test, solved again by one that wasn't told the answer. It goes nowhere until
 * the teacher takes it.
 */
export async function writeQuestionForTest({
  assignmentId,
  skillId,
}: {
  assignmentId: string;
  skillId: string;
}): Promise<SchoolAnswer<Extract<OwnQuestion, { kind: "choice" }>>> {
  const taken = await changeSchool(askForQuestion, { assignmentId, skillId });
  const skill = await readTestSkill(skillId);

  if (taken.status !== "ready" || !skill) {
    return taken.status === "ready" ? NOT_WRITTEN : taken;
  }

  const { language } = skill;
  const { schoolId, ...asked } = taken.data;

  const checked = await askAboutContent({
    ask: async () => {
      const { data: written } = await writeTestQuestion({ ...asked, language, skill });
      const item = toItem(written);

      if (!item) {
        return null;
      }

      const { kept } = await checkItemKeys({ items: [item], language, serviceTier: "priority" });
      return kept[0] ?? null;
    },
    schoolId,
  });

  if (!checked) {
    return NOT_WRITTEN;
  }

  const { options, question } = checked.item;

  return {
    data: {
      kind: "choice",
      options: options.map(({ text }) => text),
      right: options.findIndex(({ isCorrect }) => isCorrect),
      text: question,
    },
    status: "ready",
  };
}
