"use server";

import { adaptPlanFromMock } from "@zoonk/core/exams/mocks/adapt-plan-from-mock";
import { endMockBreak } from "@zoonk/core/exams/mocks/end-mock-break";
import { finishMock } from "@zoonk/core/exams/mocks/finish-mock";
import { getMock } from "@zoonk/core/exams/mocks/get-mock";
import { gradeMockEssays } from "@zoonk/core/exams/mocks/grade-mock-essays";
import { mockAnswerInputSchema } from "@zoonk/core/exams/mocks/mock-answer-contract";
import {
  type MockView,
  mockPlanOfferInputSchema,
  mockTimeZoneInputSchema,
} from "@zoonk/core/exams/mocks/mock-contract";
import { recordMockPlay } from "@zoonk/core/exams/mocks/record-mock-play";
import { saveMockAnswer } from "@zoonk/core/exams/mocks/save-mock-answer";
import { submitMockSection } from "@zoonk/core/exams/mocks/submit-mock-section";
import {
  type MockEssayGrading,
  type MockHandIn,
  type MockPlanOfferOutcome,
  type MockPlayOutcome,
} from "@zoonk/learn/mock/mock-screen";
import { postAsLearner } from "@zoonk/learner-web/lib/api/learner-api";
import { logRefusedInput } from "@zoonk/learner-web/lib/refused-input";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";

const blockIdSchema = uuidSchema();
const writingSchema = z.object({ generationId: z.string() });
const sectionSchema = z.int().min(0);

async function readMock(blockId: string): Promise<MockView | null> {
  const result = await getMock(blockId);
  return result.status === "ready" ? result.mock : null;
}

/**
 * Never says whether the answer is right. Null when signed out or signed in as someone else, so the
 * answer stays on the device and goes again once its owner is back.
 */
export async function saveMockAnswerAction(
  blockId: unknown,
  answer: unknown,
): Promise<boolean | null> {
  const id = blockIdSchema.safeParse(blockId);
  const input = mockAnswerInputSchema.safeParse(answer);

  if (!id.success || !input.success) {
    await logRefusedInput("saveMockAnswerAction", id.error ?? input.error);
    return false;
  }

  const result = await saveMockAnswer({ blockId: id.data, input: input.data });

  if (result.status === "unauthorized" || result.status === "notFound") {
    return null;
  }

  return result.status === "saved";
}

export async function submitMockSectionAction(
  blockId: unknown,
  section: unknown,
  timeZone: unknown,
): Promise<MockHandIn | null> {
  const id = blockIdSchema.safeParse(blockId);
  const index = sectionSchema.safeParse(section);
  const input = mockTimeZoneInputSchema.safeParse({ timeZone });

  if (!id.success || !index.success || !input.success) {
    await logRefusedInput("submitMockSectionAction", id.error ?? index.error ?? input.error);
    return null;
  }

  const result = await submitMockSection({
    blockId: id.data,
    input: input.data,
    section: index.data,
  });

  // A section already handed in from another tab still shows the mock as it stands.
  return "mock" in result && result.mock
    ? { mock: result.mock, onboardingMissions: result.onboardingMissions }
    : null;
}

export async function endMockBreakAction(blockId: unknown) {
  const id = blockIdSchema.safeParse(blockId);

  if (!id.success) {
    await logRefusedInput("endMockBreakAction", id.error);
    return null;
  }

  // A break that ran out on its own already started the next section: the mock shows it.
  await endMockBreak({ blockId: id.data });
  return readMock(id.data);
}

export async function recordMockPlayAction(
  blockId: unknown,
  setId: unknown,
): Promise<MockPlayOutcome | null> {
  const id = blockIdSchema.safeParse(blockId);
  const set = blockIdSchema.safeParse(setId);

  if (!id.success || !set.success) {
    await logRefusedInput("recordMockPlayAction", id.error ?? set.error);
    return null;
  }

  const result = await recordMockPlay({ blockId: id.data, setId: set.data });

  return result.status === "counted" || result.status === "usedUp"
    ? { played: result.played, status: result.status }
    : null;
}

/** The API starts the run writing a paper that isn't written yet, so the start goes through it. */
export async function startMockSpeakingAction(
  blockId: unknown,
): Promise<MockView | { generationId: string } | null> {
  const id = blockIdSchema.safeParse(blockId);

  if (!id.success) {
    await logRefusedInput("startMockSpeakingAction", id.error);
    return null;
  }

  const response = await postAsLearner({
    path: `/v1/mocks/${encodeURIComponent(id.data)}/speaking`,
  });

  if (!response.ok) {
    return null;
  }

  return writingSchema.safeParse(response.json).data ?? readMock(id.data);
}

export async function finishMockAction(
  blockId: unknown,
  timeZone: unknown,
): Promise<MockHandIn | null> {
  const id = blockIdSchema.safeParse(blockId);
  const input = mockTimeZoneInputSchema.safeParse({ timeZone });

  if (!id.success || !input.success) {
    await logRefusedInput("finishMockAction", id.error ?? input.error);
    return null;
  }

  const result = await finishMock({ blockId: id.data, input: input.data });

  return "mock" in result && result.status === "finished" && result.mock
    ? { mock: result.mock, onboardingMissions: result.onboardingMissions }
    : null;
}

export async function gradeMockEssaysAction(
  blockId: unknown,
  timeZone: unknown,
): Promise<MockEssayGrading | null> {
  const id = blockIdSchema.safeParse(blockId);
  const input = mockTimeZoneInputSchema.safeParse({ timeZone });

  if (!id.success || !input.success) {
    await logRefusedInput("gradeMockEssaysAction", id.error ?? input.error);
    return null;
  }

  const result = await gradeMockEssays({ blockId: id.data, input: input.data });

  if (result.status !== "graded") {
    return null;
  }

  const mock = await readMock(id.data);
  return mock ? { mock, status: "graded" } : null;
}

export async function adaptPlanFromMockAction(
  blockId: unknown,
  offer: unknown,
  timeZone: unknown,
): Promise<MockPlanOfferOutcome | null> {
  const id = blockIdSchema.safeParse(blockId);
  const input = mockPlanOfferInputSchema.safeParse({ offer, timeZone });

  if (!id.success || !input.success) {
    await logRefusedInput("adaptPlanFromMockAction", id.error ?? input.error);
    return null;
  }

  const result = await adaptPlanFromMock({ blockId: id.data, input: input.data });

  if (result.status === "applied") {
    return { lessonsSkipped: result.lessonsSkipped, status: "applied" };
  }

  return result.status === "unchanged" ? { status: "unchanged" } : null;
}
