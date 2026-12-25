import "server-only";
import { type Goal, type TransactionClient, prisma } from "@zoonk/db";
import { loadListeningExam, toListeningExam } from "../../listening/listening-exam";
import { getMockFormatMix } from "../mock-format-mix";
import { planOptionMock } from "../mock-option-plan";
import { type MockOption } from "../mock-options";
import {
  type MockCandidate,
  type MockPlan,
  countPlannedQuestions,
  getPlannedItemIds,
} from "../mock-plan";
import { outlineWrittenPrompts } from "../written-test-plan";
import { type AnytimeMockSetup, loadMockSkillIds } from "./anytime-mock-setup";
import { loadMockCandidates } from "./mock-candidates";
import { loadListeningCandidates } from "./mock-listening";

export type BankPlan = {
  candidates: MockCandidate[];
  plan: MockPlan & { reused: number };
  available: AnytimeMockSetup;
  reuse: boolean;
};

async function loadAvailableSetup({
  client,
  goal,
  reuse,
  now,
  setup,
  userId,
}: BankInput & { client: TransactionClient }) {
  if (setup.missingParts.length === 0 && setup.listening.size === 0) {
    return setup;
  }

  const audio = await loadListeningCandidates({
    client,
    exam:
      client === prisma
        ? toListeningExam({ ...goal, examBlueprint: setup.blueprint })
        : await loadListeningExam(goal.id, client),
    mix: getMockFormatMix(setup.structure),
    now,
    reuse,
    userId,
  });

  return {
    ...setup,
    listening: audio.recordings,
    missingParts: audio.missingParts,
    unvoiced: audio.unvoiced,
  };
}

type BankInput = {
  goal: Goal;
  setup: AnytimeMockSetup;
  userId: string;
  client?: TransactionClient;
  reuse?: boolean;
  now?: Date;
};

export async function planFromBank({
  option,
  ...input
}: BankInput & { option: MockOption }): Promise<BankPlan> {
  // A paper that sits only written questions reads nothing from the reserve.
  const bank =
    option.questions === 0
      ? { available: input.setup, reuse: input.reuse ?? false, text: [] }
      : await loadMockBank(input);

  return planFromMockBank({ bank, option });
}

export async function loadMockBank({
  client = prisma,
  now,
  reuse = false,
  goal,
  setup,
  userId,
}: BankInput) {
  const loaded = await loadMockCandidates({
    client,
    goal,
    now,
    reuse,
    skillIds: await loadMockSkillIds(goal.id, client),
    structure: setup.structure,
    userId,
  });

  const available =
    reuse || client !== prisma
      ? await loadAvailableSetup({ client, goal, now, reuse, setup, userId })
      : setup;

  return { available, reuse, text: loaded };
}

function countReused({
  candidates,
  plan,
}: {
  candidates: readonly MockCandidate[];
  plan: MockPlan;
}): number {
  const answered = new Set(
    candidates.filter((candidate) => candidate.answered).map((candidate) => candidate.itemId),
  );

  return Math.min(
    countPlannedQuestions(plan),
    getPlannedItemIds(plan).filter((id) => answered.has(id)).length,
  );
}

export function planFromMockBank({
  bank,
  option,
}: {
  bank: Awaited<ReturnType<typeof loadMockBank>>;
  option: MockOption;
}): BankPlan {
  const { available, reuse, text } = bank;
  const candidates = [...text, ...[...available.listening.values()].flat()];

  const paper = {
    ...available,
    essays: outlineWrittenPrompts({ day: option.day, structure: available.structure }),
    option,
  };

  const freshPlan = planOptionMock({ ...paper, candidates: text.filter((item) => !item.answered) });

  if (!reuse || countPlannedQuestions(freshPlan) === option.questions) {
    return {
      available,
      candidates,
      plan: { ...freshPlan, reused: countReused({ candidates, plan: freshPlan }) },
      reuse,
    };
  }
  // A fresh paper leaves out questions the learner answered; fair use admits them when it falls short.
  const plan = planOptionMock({
    ...paper,
    candidates: text.map((item) => ({ ...item, answered: false })),
  });

  return {
    available,
    candidates,
    plan: { ...plan, reused: countReused({ candidates, plan }) },
    reuse,
  };
}
