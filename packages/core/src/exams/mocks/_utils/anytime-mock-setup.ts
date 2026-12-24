import "server-only";
import { type Goal, type TransactionClient, and, jsonAt, prisma } from "@zoonk/db";
import { readDatabaseFacts } from "../../../_utils/read-database-facts";
import { loadGoalSkillIds } from "../../../learner/_utils/goal-skill-graph";
import { type SavedPlan } from "../../../learner/facts/saved-plan";
import { type ExamStructure } from "../../../library/exams/blueprint-contract";
import {
  type LearnerExamBlueprint,
  loadLearnerBlueprint,
  readLearnerExamContent,
} from "../../../library/exams/words/learner-exam";
import { parsePlanGraph } from "../../../plans/path/plan-state";
import { readExamPicks } from "../../choices/exam-choices";
import { loadExamPicks } from "../../choices/load-exam-choices";
import { getExamName } from "../../exam-name";
import { toListeningExam } from "../../listening/listening-exam";
import { type AnytimeMockChoice } from "../mock-contract";
import { getDaySections } from "../mock-day-sections";
import { getMockFormatMix } from "../mock-format-mix";
import { type MockTypedPart } from "../mock-left-out";
import { type MockOption, findMockOption, listMockOptions } from "../mock-options";
import { type MockCandidate } from "../mock-plan";
import { type MockSizeSource } from "../mock-view-contract";
import { type MockEssayCandidate } from "../written-parts";
import { loadExamPlanAreas } from "./mock-candidates";
import { loadMockEssays } from "./mock-essays";
import { type MockListening, loadListeningCandidates } from "./mock-listening";
import { loadMockPace } from "./mock-pace";
import { readMockSpeakingFormat } from "./mock-speaking-format";
import { loadBankTypedParts } from "./mock-typed-parts";
import { withMockWritingAvailability } from "./mock-writing-choices";
import { hasStoredTimeRunOutAway } from "./owned-mock";
import { readMockSizeSource, readMockStructure, readUnpickedChoices } from "./read-mock-structure";

export type AnytimeMockSetup = {
  blueprint: LearnerExamBlueprint | null;
  /** The written prompts the learner has not seen yet. */
  essays: MockEssayCandidate[];
  examName: string;
  goalAreas: string[];
  graph: Awaited<ReturnType<typeof loadExamPlanAreas>>["graph"];
  listening: ReadonlyMap<string, readonly MockCandidate[]>;
  unvoiced: ReadonlySet<string>;
  missingParts: MockListening["missingParts"];
  options: MockOption[];
  sizeSource: MockSizeSource;
  speaking: boolean;
  structure: ExamStructure | null;
};

type AnytimeMockPage = {
  now?: Date;
  essays: Promise<MockEssayCandidate[]>;
  plan: Promise<SavedPlan | null>;
  typed: Promise<MockTypedPart[]>;
};

export async function loadAnytimeMockSetup({
  blueprint: knownBlueprint,
  goal,
  page,
  wording,
}: {
  blueprint?: LearnerExamBlueprint | null | Promise<LearnerExamBlueprint | null>;
  goal: Goal;
  page?: AnytimeMockPage;
  wording?: "read" | "store";
}): Promise<AnytimeMockSetup> {
  const plan = page ? await page.plan : undefined;

  const [blueprint, { areas, graph }, pace, essays, picks, typed] = await Promise.all([
    knownBlueprint === undefined && goal.examBlueprintId
      ? loadLearnerBlueprint({
          examBlueprintId: goal.examBlueprintId,
          language: goal.language,
          wording,
        })
      : (knownBlueprint ?? null),
    loadExamPlanAreas(goal.id, plan ?? undefined),
    loadMockPace(goal.examBlueprintId),
    page?.essays ?? loadMockEssays({ goal, userId: goal.userId }),
    plan === undefined ? loadExamPicks(goal.id) : readExamPicks(plan?.settings),
    page?.typed ?? loadBankTypedParts(goal.examBlueprintId),
  ]);

  const notice = blueprint ? readLearnerExamContent(blueprint).structure : null;

  const structure = blueprint
    ? readMockStructure({ blueprint, includePendingWriting: true, picks })
    : null;

  const [{ recordings, unvoiced, missingParts }, speaking] = await Promise.all([
    loadListeningCandidates({
      exam: toListeningExam({ ...goal, examBlueprint: blueprint }),
      mix: getMockFormatMix(structure),
      now: page?.now,
      userId: goal.userId,
    }),
    readMockSpeakingFormat({ blueprint, goal, structure }),
  ]);

  const goalAreas = [...new Set(areas.values())];

  const buildable =
    picks.examSubjects.length > 0
      ? Boolean(structure?.subjects.length)
      : blueprint !== null || areas.size > 0;

  return {
    blueprint,
    essays,
    examName: getExamName({ blueprint, goal }),
    goalAreas,
    graph,
    listening: recordings,
    missingParts,
    options: buildable
      ? listMockOptions({
          goalAreas,
          listening: new Set([...recordings.keys(), ...unvoiced]),
          pace,
          speaking: speaking !== null,
          structure,
          typed,
          unpicked: readUnpickedChoices({ blueprint, picks }),
        }).map((option) => withMockWritingAvailability({ option, picks, structure: notice }))
      : [],
    sizeSource: readMockSizeSource(blueprint),
    speaking: speaking !== null,
    structure,
    unvoiced,
  };
}

export function listMissingRecordings({
  option,
  setup,
}: {
  option: Pick<MockOption, "kind" | "day">;
  setup: AnytimeMockSetup;
}): string[] {
  if ((option.kind !== "full" && option.kind !== "half") || setup.unvoiced.size === 0) {
    return [];
  }

  return getDaySections({ day: option.day, listening: setup.unvoiced, structure: setup.structure })
    .filter((section) => section.kind === "listening")
    .flatMap((section) => section.name ?? []);
}

export function resolveAnytimeOption({
  choice,
  setup,
}: {
  choice: AnytimeMockChoice;
  setup: AnytimeMockSetup;
}): MockOption | null {
  return findMockOption({ options: setup.options, shape: choice.shape });
}

export async function findRunningAnytimeMock({
  client = prisma,
  goalId,
  now: requestInstant,
  userId,
}: {
  client?: TransactionClient;
  goalId: string;
  now?: Date | Promise<Date>;
  userId: string;
}) {
  const active = await client.orm.public.MockExam.where((row, tools) =>
    and(
      row.blockId.isNull(),
      jsonAt(tools, row.conditions, ["purpose"]).eq("practice"),
      row.goalId.eq(goalId),
      row.status.eq("active"),
      row.userId.eq(userId),
    ),
  )
    .orderBy((row) => row.startedAt.desc())
    .include("answers", (answers) => answers.select("answer"))
    .all();

  const instant = requestInstant === undefined ? undefined : await requestInstant;
  const now = instant?.getTime() ?? Date.now();
  return active.find((mock) => !hasStoredTimeRunOutAway({ mock, now })) ?? null;
}

export async function loadMockSkillIds(
  goalId: string,
  client: TransactionClient = prisma,
): Promise<string[]> {
  const [plan, lessonSkillIds] = await readDatabaseFacts(
    client,
    () => client.orm.public.Plan.where({ goalId }).select("graph").first(),
    () => loadGoalSkillIds(goalId, client),
  );

  const graphSkillIds = parsePlanGraph(plan?.graph).skills.map((skill) => skill.skillId);
  return [...new Set([...graphSkillIds, ...lessonSkillIds])];
}
