import { type Goal, type Plan, type TransactionClient, eq, foundRow, tables } from "@zoonk/db";
import "server-only";
import { isJsonObject } from "@zoonk/utils/json";
import { type UsageDecision } from "../../../entitlements/contract";
import { findUnpickedChoices, listExamChoiceViews } from "../../../exams/choices/exam-choice-views";
import { type ExamChoice } from "../../../exams/choices/exam-choices";
import { loadExamPicks } from "../../../exams/choices/load-exam-choices";
import { formatExamName } from "../../../exams/exam-name";
import { isOtherCountryExam } from "../../../library/exams/exam-country";
import { findSharedReading } from "../../../library/exams/exam-identity";
import { type ExamReading } from "../../../library/exams/exam-reading";
import { findExam } from "../../../library/exams/find-exam";
import { searchExamJob } from "../../../library/exams/find-exam-job";
import { linkGoalNotice } from "../../../library/exams/link-goal-notice";
import { type ExamWithEntries } from "../../../library/exams/load-exam-entries";
import { oweExamIdentityResearch } from "../../../library/exams/owe-exam-research";
import {
  readLearnerExamStructure,
  toLearnerBlueprint,
} from "../../../library/exams/words/learner-exam";
import { getPlanState } from "../../../plans/_utils/plan-context";
import { lockSourceBlueprint } from "../../../plans/_utils/plan-source-publication";
import { applyPlanOperations } from "../../../plans/path/plan-operations";
import { getAnsweredQuestions, isJobExam } from "../onboarding-steps";
import { loadEntryQuestion } from "./exam-entry-question";
import { type GoalAnswerInput } from "./onboarding-answer-details";

type AnswerTo<Question> = Extract<GoalAnswerInput, { question: Question }>;

/** One of the exam's jobs, phases or papers that an answer says is the learner's, its notice already read. */
export type SaidEntry = {
  /** Null for a job they typed: the exam the choice listed, which their goal may still be named after. */
  exam: ExamWithEntries | null;
  examBlueprintId: string;
  name: string;
  pick: ExamChoice | null;
};

type ReadAnswer = {
  /** What's left to save of the answer: the choices inside the goal's own notice. */
  input: GoalAnswerInput;
  /** Null when the answer names none of them, or the one the goal is on. */
  said: SaidEntry | null;
};

async function readPickedEntry(goal: Goal, input: AnswerTo<"examChoice">): Promise<ReadAnswer> {
  const question = await loadEntryQuestion({ goal, picks: await loadExamPicks(goal.id) });

  if (!question || !input.choices) {
    return { input, said: null };
  }

  const { exam, taken } = question;
  // Until the goal is on a notice, which entry it takes is all its screen asks.
  const isEntryPick = ({ group }: ExamChoice) => !taken || group === exam.name;
  const picked = input.choices.find((choice) => isEntryPick(choice))?.subjects[0];

  // A screen drawn before the exam had words in the learner's language sends its own.
  const entry = exam.entries.find(
    ({ name, reading }) => name === picked || reading.officialRole === picked,
  );

  return entry && entry !== taken
    ? {
        input,
        said: { exam, examBlueprintId: entry.reading.id, name: entry.name, pick: entry.pick },
      }
    : {
        input: { ...input, choices: input.choices.filter((choice) => !isEntryPick(choice)) },
        said: null,
      };
}

async function readTypedJob(goal: Goal, input: AnswerTo<"target">): Promise<ReadAnswer> {
  const { examBlueprintId, examId, kind, language } = goal;
  const details = isJsonObject(goal.details) ? goal.details : {};
  const job = isJobExam({ details, kind }) ? input.target : null;
  const exam = job && examId ? await findExam(examId) : null;

  const { reading } =
    exam && !exam.ownerId
      ? await searchExamJob({ exam, languages: [language], role: job })
      : { reading: null };

  return {
    input,
    said:
      job && reading && reading.id !== examBlueprintId
        ? { exam: null, examBlueprintId: reading.id, name: job, pick: null }
        : null,
  };
}

/** Before the write that saves it, so the exam's words can be written first. */
export async function readEntryAnswer({
  goal,
  input,
}: {
  goal: Goal;
  input: GoalAnswerInput;
}): Promise<ReadAnswer> {
  switch (input.question) {
    case "examChoice":
      return readPickedEntry(goal, input);
    case "target":
      return readTypedJob(goal, input);
    case "buddy":
    case "contentCountry":
    case "level":
    case "placement":
    case "reason":
    case "targetDate":
      return { input, said: null };
    default:
      return input satisfies never;
  }
}

/** A goal still named after its exam says the entry too, as one started from its button does. */
function getEntryNames({
  goal: { displayName, title },
  said: { exam, name },
}: {
  goal: Pick<Goal, "displayName" | "title">;
  said: SaidEntry;
}): { displayName?: string; title?: string } {
  if (!exam) {
    return {};
  }

  const withEntry = (role: string) =>
    formatExamName({ name: exam.name, role: role === exam.name ? null : role });

  const given = new Set([exam.name, ...exam.entries.map((entry) => withEntry(entry.name))]);

  return {
    ...(displayName && given.has(displayName) && { displayName: withEntry(name) }),
    ...(given.has(title) && { title: withEntry(name) }),
  };
}

async function savePick(
  tx: TransactionClient,
  { goal, pick }: { goal: Goal; pick: ExamChoice },
): Promise<void> {
  const plan = foundRow(await tx.query.plans.findFirst({ where: { goalId: goal.id } }));

  const applied = applyPlanOperations({
    goalKind: goal.kind,
    operations: [{ kind: "setExamChoice", ...pick }],
    state: getPlanState({ goal, plan }),
    today: new Date(),
  });

  if ("error" in applied) {
    throw new Error(`An exam's own option can't be picked: ${applied.error}`);
  }

  foundRow(
    await tx
      .update(tables.plans)
      .set({ settings: applied.state.settings })
      .where(eq(tables.plans.id, plan.id))
      .returning({ id: tables.plans.id }),
  );
}

/** Whether the notice has a choice of its own left, such as a job's specialty, which its screen asks next. */
async function hasOwnChoice(
  tx: TransactionClient,
  { goal, reading }: { goal: Goal; reading: ExamReading },
): Promise<boolean> {
  const [picks, blueprint] = await Promise.all([
    loadExamPicks(goal.id, tx),
    toLearnerBlueprint({ blueprint: reading, language: goal.language }, tx),
  ]);

  const structure = readLearnerExamStructure(blueprint);

  return (
    structure !== null &&
    findUnpickedChoices(listExamChoiceViews({ picks, structure })).hasUnpickedChoice
  );
}

/**
 * The notice already read for what the learner says is theirs is linked with the answer itself, so
 * nothing looks for it again. Runs with the goal's plan locked. Null when it's gone or another
 * country's: nothing is saved, and the steps ask again. The caller rolls back a refused one.
 */
export async function saveSaidEntry(
  tx: TransactionClient,
  {
    current,
    details,
    said,
  }: {
    current: Goal & { plan: Plan | null };
    /** With the answer in them. */
    details: Record<string, unknown>;
    said: SaidEntry;
  },
): Promise<UsageDecision | null> {
  await lockSourceBlueprint(tx, said.examBlueprintId);
  const reading = await findSharedReading(said.examBlueprintId, tx);

  if (!reading || isOtherCountryExam({ blueprint: reading, goal: current })) {
    return null;
  }

  const goal = { ...current, details };
  await linkGoalNotice(tx, { goal, reading, wording: "store" });

  if (said.pick) {
    await savePick(tx, { goal, pick: said.pick });
  }

  const asksMore = said.exam !== null && (await hasOwnChoice(tx, { goal, reading }));
  const answered = getAnsweredQuestions(details);

  foundRow(
    await tx
      .update(tables.goals)
      .set({
        ...getEntryNames({ goal: current, said }),
        details: {
          ...details,
          ...(said.exam && { entryAsked: true }),
          answered: asksMore ? answered.filter((step) => step !== "examChoice") : answered,
        },
      })
      .where(eq(tables.goals.id, current.id))
      .returning({ id: tables.goals.id }),
  );

  return oweExamIdentityResearch(tx, current);
}
