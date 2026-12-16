import "server-only";
import { prisma } from "@zoonk/db";
import { readMockEssays } from "../../learner/facts/mock-essays";
import { getRequestInstant } from "../../learner/facts/request-instant";
import { readSavedPlan } from "../../learner/facts/saved-plan";
import { readLearnerExamBlueprint } from "../../library/exams/read-exam-blueprint";
import { readLearnerExamContent } from "../../library/exams/words/learner-exam";
import { resolveViewGoal } from "../../view-models/_utils/resolve-view-goal";
import { subjectLabels } from "../_utils/subject-labels";
import { getExamAreaColor } from "../exam-area-colors";
import { getExamDocument } from "../exam-document";
import { getAnytimeMockAccess } from "./_utils/anytime-mock-access";
import {
  findRunningAnytimeMock,
  loadAnytimeMockSetup,
  resolveAnytimeOption,
} from "./_utils/anytime-mock-setup";
import { canReuseMockItems, isCompleteMock, planFromBank } from "./_utils/create-anytime-mock";
import { findRecentMocks, toMockSummary } from "./_utils/finished-mocks";
import { readMockSupplyRequest } from "./_utils/mock-supply-request";
import { getBankTypedParts } from "./_utils/mock-typed-parts";
import { type MockOptionsView, mockConditionsSchema } from "./mock-contract";
import { getOptionLastPercent } from "./mock-option-results";
import { nameOptionAreas } from "./mock-options";
import { nameMockResult, nameMockShape } from "./mock-result-names";

export type MockOptionsResult =
  | { status: "ready"; view: MockOptionsView }
  | { status: "noGoal" | "notExam" | "notFound" | "unauthorized" };

export async function getMockOptions({
  goalId,
}: { goalId?: string } = {}): Promise<MockOptionsResult> {
  "use cache: private";

  const resolved = await resolveViewGoal(goalId);

  if (resolved.status !== "ready") {
    return resolved;
  }

  const { goal } = resolved;

  if (goal.kind !== "exam") {
    return { status: "notExam" };
  }

  const now = await getRequestInstant();

  const [setup, access, running, recent] = await Promise.all([
    loadAnytimeMockSetup({
      blueprint: goal.examBlueprintId
        ? readLearnerExamBlueprint({ blueprintId: goal.examBlueprintId, language: goal.language })
        : null,
      goal,
      page: {
        essays: readMockEssays(goal.userId, goal.id, goal.examBlueprintId),
        now,
        plan: readSavedPlan(goal.userId, goal.id),
        typed: getBankTypedParts(goal.examBlueprintId),
      },
    }),
    getAnytimeMockAccess(goal),
    findRunningAnytimeMock({ goalId: goal.id, now, userId: goal.userId }),
    findRecentMocks(goal.id),
  ]);

  const conditions = running ? mockConditionsSchema.safeParse(running.conditions).data : null;

  const { shape } = readMockSupplyRequest(goal.requestedMock);
  const option = shape && resolveAnytimeOption({ choice: { shape }, setup });

  const requestedPlan =
    option &&
    (await planFromBank({
      goal,
      now,
      option,
      reuse: await canReuseMockItems(prisma, goal.userId, now),
      setup,
      userId: goal.userId,
    }));

  const colorFor = getExamAreaColor({
    graph: setup.graph,
    structure: setup.blueprint ? readLearnerExamContent(setup.blueprint).structure : null,
  });

  const nameOf = subjectLabels({
    areas: setup.goalAreas,
    subjects: setup.structure?.subjects ?? [],
  });

  const sat = recent.map((mock) => ({
    result: nameMockResult({ nameOf, result: mock.result }).result,
    shape: nameMockShape(mock.shape, nameOf),
  }));

  const options = nameOptionAreas({
    nameOf,
    options: setup.options,
    structure: setup.structure,
  }).map((entry) => {
    const lastPercent = getOptionLastPercent({ mocks: sat, option: entry });
    return lastPercent === undefined ? entry : { ...entry, lastPercent };
  });

  const [latest] = recent;
  const lastMock = latest ? toMockSummary(latest) : null;
  const areas = new Set(options.flatMap((entry) => entry.areas));

  return {
    status: "ready",
    view: {
      access,
      areaColors: Object.fromEntries([...areas].map((area) => [area, colorFor(area)])),
      examDocument: getExamDocument(goal),
      examName: setup.examName,
      goalId: goal.id,
      lastMock: lastMock && { ...lastMock, shape: nameMockShape(lastMock.shape, nameOf) },
      options,
      requested:
        option && shape && requestedPlan
          ? {
              shape: { ...shape, kind: option.kind },
              status: isCompleteMock({
                option,
                plan: requestedPlan.plan,
                setup: requestedPlan.available,
              })
                ? "ready"
                : "preparing",
            }
          : null,
      running:
        running && conditions
          ? { id: running.id, purpose: conditions.purpose, shape: conditions.shape }
          : null,
      sizeSource: setup.sizeSource,
    },
  };
}
