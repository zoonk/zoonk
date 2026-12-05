import { prisma } from "@zoonk/db";
import { expect, test } from "@zoonk/e2e/fixtures";
import { examViewResponseSchema } from "../src/lib/openapi/schemas/exams";
import { placementResponseSchema } from "../src/lib/openapi/schemas/learner";
import { mockViewResponseSchema } from "../src/lib/openapi/schemas/mock-exam";
import { mockOptionsResponseSchema } from "../src/lib/openapi/schemas/mocks";
import { planResponseSchema } from "../src/lib/openapi/schemas/plans";
import { createBearerLearner } from "./helpers/bearer";
import { createBreakExamGoal } from "./helpers/exams";
import { readBody } from "./helpers/response";

test("assigns one area color across views that show different subsets of the goal", async () => {
  const { api, userId } = await createBearerLearner({
    baseURL: process.env.E2E_BASE_URL ?? "",
    prefix: "exam-area-colors",
  });

  const first = "Ciências da Natureza";
  const second = "Inglês";
  const { goal } = await createBreakExamGoal(userId, { areas: [second, first] });
  const now = new Date();

  const mock = await prisma.mockExam.create({
    data: {
      conditions: {
        day: null,
        examQuestions: 20,
        fullLength: false,
        partialCredit: "allOrNothing",
        purpose: "practice",
        reused: 0,
        scoring: "raw",
        sections: [
          { essays: [], itemIds: [], minutes: 12, name: second, questions: 12, routing: null },
        ],
        shape: null,
        startTime: null,
        timeZone: null,
        timedOutSections: [],
        wrongPenalty: 0,
      },
      examBlueprintId: goal.examBlueprintId,
      finishedAt: now,
      goalId: goal.id,
      result: {
        areas: [
          {
            correct: 8,
            name: second,
            score: null,
            secondsPerQuestion: 30,
            targetSecondsPerQuestion: null,
            total: 12,
          },
        ],
        blank: 4,
        calibration: null,
        coherence: null,
        correct: 8,
        irt: null,
        minutesUsed: 6,
        net: null,
        plannedMinutes: 12,
        preparation: null,
        previous: null,
        scoring: "raw",
        topics: [],
        total: 12,
        unansweredAtTimeout: 0,
      },
      sectionStartedAt: now,
      status: "finished",
      userId,
    },
  });

  const path = `/v1/goals/${goal.id}`;

  const [exam, options, result, focus, plan] = await Promise.all([
    api
      .get(`${path}/exam`)
      .then((response) => readBody({ response, schema: examViewResponseSchema })),
    api
      .get(`${path}/mocks`)
      .then((response) => readBody({ response, schema: mockOptionsResponseSchema })),
    api
      .get(`/v1/mocks/${mock.id}`)
      .then((response) => readBody({ response, schema: mockViewResponseSchema })),
    api
      .get(`${path}/placement`)
      .then((response) => readBody({ response, schema: placementResponseSchema })),
    api.get(`${path}/plan`).then((response) => readBody({ response, schema: planResponseSchema })),
  ]);

  expect(exam).toMatchObject({
    map: {
      subjects: expect.arrayContaining([
        expect.objectContaining({ colorKey: "math", name: second }),
      ]),
    },
    progress: { subjects: [{ colorKey: "math", name: second }] },
  });

  expect(options).toMatchObject({ areaColors: { [first]: "business", [second]: "math" } });

  expect(result).toMatchObject({
    result: { areas: [{ colorKey: "math", name: second }] },
    sections: [{ colorKey: "math", name: second }],
  });

  expect(focus).toMatchObject({
    focusTest: {
      subjects: [
        { colorKey: "math", name: second },
        { colorKey: "business", name: first },
      ],
    },
  });

  expect(
    Object.fromEntries(plan.areas.map(({ colorKey, name }) => [name, colorKey])),
  ).toStrictEqual({ [first]: "business", [second]: "math" });

  await api.dispose();
});
