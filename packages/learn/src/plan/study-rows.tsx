"use client";

import { type PlanPathView } from "@zoonk/core/plans/plan-path-view-contract";
import { DumbbellIcon, TimerIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { SelectRow } from "../_components/select-row";
import { usePlanScreen } from "./plan-context";
import { usePlanChange } from "./use-plan-change";
import { useTappedChoice } from "./use-tapped-choice";

type Steering = PlanPathView["steering"];
type PracticeAmount = Steering["practice"]["amount"];
type MockCadence = NonNullable<Steering["mocks"]>["cadence"];

const AMOUNTS = ["off", "less", "usual", "more"] as const satisfies PracticeAmount[];
const CADENCES = ["usual", "weekly", "off"] as const satisfies MockCadence[];

function useOffWord() {
  const t = useExtracted();

  return t({
    description: "[setting] The choice that takes practice or mock exams out of the plan.",
    message: "Off",
  });
}

function useUsualWord() {
  const t = useExtracted();

  return t({
    description:
      "[setting] The choice that keeps practice or mock exams as often as the plan normally has them.",
    message: "Usual",
  });
}

export function PracticeAmountRow() {
  const t = useExtracted();
  const tStop = useExtracted("stepKinds");
  const { amount } = usePlanScreen().plan.steering.practice;
  const { change, isPending } = usePlanChange();
  const choice = useTappedChoice<PracticeAmount>(amount);

  const names: Record<PracticeAmount, string> = {
    less: t({
      description: "[setting] How much practice the plan has: less than usual.",
      message: "Less",
    }),
    more: t({
      description: "[setting] How much practice the plan has: more than usual.",
      id: "practiceAmountMore",
      message: "More",
    }),
    off: useOffWord(),
    usual: useUsualWord(),
  };

  return (
    <SelectRow
      icon={<DumbbellIcon />}
      label={tStop({
        description: "[noun] Names the practice kind of study step.",
        message: "Practice",
      })}
      onChange={(value) => {
        const picked = AMOUNTS.find((option) => option === value);

        if (picked) {
          void change([{ amount: picked, kind: "setPractice", until: null }], choice.pick(picked));
        }
      }}
      pending={isPending}
      shown={names[choice.shown]}
      value={choice.shown}
    >
      {AMOUNTS.map((option) => (
        <option key={option} value={option}>
          {names[option]}
        </option>
      ))}
    </SelectRow>
  );
}

/** Only an exam's plan has mocks. */
export function MockCadenceRow() {
  const t = useExtracted();
  const { mocks } = usePlanScreen().plan.steering;
  const { change, isPending } = usePlanChange();
  const choice = useTappedChoice<MockCadence | null>(mocks?.cadence ?? null);

  const names: Record<MockCadence, string> = {
    off: useOffWord(),
    usual: useUsualWord(),
    weekly: t({
      description: "[setting] How often mock exams come in the plan: one each week.",
      message: "Weekly",
    }),
  };

  if (!choice.shown) {
    return null;
  }

  return (
    <SelectRow
      icon={<TimerIcon />}
      label={t("Mock exams")}
      onChange={(value) => {
        const picked = CADENCES.find((option) => option === value);

        if (picked) {
          void change([{ cadence: picked, kind: "setMockCadence" }], choice.pick(picked));
        }
      }}
      pending={isPending}
      shown={names[choice.shown]}
      value={choice.shown}
    >
      {CADENCES.map((option) => (
        <option key={option} value={option}>
          {names[option]}
        </option>
      ))}
    </SelectRow>
  );
}
