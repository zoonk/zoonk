import "server-only";
import { type Goal, type TransactionClient, prisma } from "@zoonk/db";
import { loadListeningExam, toListeningExam } from "../../listening/listening-exam";
import { getMockFormatMix } from "../mock-format-mix";
import { planOptionMock } from "../mock-option-plan";
import { type MockOption } from "../mock-options";
import { type MockCandidate, type MockPlan, countPlannedQuestions } from "../mock-plan";
import { countReused } from "../mock-reuse";
import { outlineWrittenPrompts } from "../written-test-plan";
import { type AnytimeMockSetup, loadMockSkillIds } from "./anytime-mock-setup";
import { loadMockCandidates } from "./mock-candidates";
import { loadListeningCandidates } from "./mock-listening";

type BankPlan = {
  candidates: MockCandidate[];
  plan: MockPlan;
  available: AnytimeMockSetup;
  reuse: boolean;
};

type MockBank = {
  client: TransactionClient;
  exclude: ReadonlySet<string>;
  goal: Goal;
  setup: AnytimeMockSetup;
  userId: string;
  reuse?: boolean;
  now?: Date;
};

async function loadAvailableSetup({ client, exclude, goal, reuse, now, setup, userId }: MockBank) {
  if (setup.missingParts.length === 0 && setup.listening.size === 0) {
    return setup;
  }

  const audio = await loadListeningCandidates({
    client,
    exam:
      client === prisma
        ? toListeningExam({ ...goal, examBlueprint: setup.blueprint })
        : await loadListeningExam(goal.id, client),
    exclude: [...exclude],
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
  exclude?: ReadonlySet<string>;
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
  exclude,
  goal,
  setup,
  userId,
}: BankInput) {
  const loaded = await loadMockCandidates({
    client,
    goal,
    itemIds: null,
    now,
    reuse,
    skillIds: await loadMockSkillIds(goal.id, client),
    structure: setup.structure,
    userId,
  });

  const protectedIds = exclude ?? new Set<string>();

  const available =
    reuse || protectedIds.size > 0 || client !== prisma
      ? await loadAvailableSetup({ client, exclude: protectedIds, goal, now, reuse, setup, userId })
      : setup;

  return { available, reuse, text: loaded.filter((item) => !protectedIds.has(item.itemId)) };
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
      plan: { ...freshPlan, reused: countReused({ candidates, sections: freshPlan.sections }) },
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
    plan: { ...plan, reused: countReused({ candidates, sections: plan.sections }) },
    reuse,
  };
}
