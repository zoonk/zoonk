import { type TestCase } from "@/lib/types";
import { type PlanRoutineFitInput } from "@zoonk/ai/tasks/plans/plan-routine-fit";
import { seedInput } from "../plan-edit-intent/memory-cases";
import { type ExpectedChange, type PlanEditExpected } from "../plan-edit-intent/scorer";

type PlanRoutineFitTestCase = TestCase<PlanEditExpected, PlanRoutineFitInput>;

function routineCase({
  changes,
  extraFacts,
  id,
  learnerKey,
  requires,
}: {
  changes: ExpectedChange[];
  extraFacts?: string[];
  id: string;
  learnerKey: string;
  requires?: string;
}): PlanRoutineFitTestCase {
  const {
    dailyMinutes,
    language,
    memory = [],
    today,
    weekdayMinutes,
  } = seedInput({ extraFacts, learnerKey, requires });

  return {
    expected: { changes },
    id: `${language}-${id}`,
    userInput: { dailyMinutes, language, memory, today, weekdayMinutes },
  };
}

export const TEST_CASES: PlanRoutineFitTestCase[] = [
  routineCase({
    changes: [{ kind: "setWeekdayMinutes", minutes: 0, weekdays: [0] }],
    extraFacts: ["Never studies on Sundays: it's family day"],
    id: "routine-family-sunday",
    learnerKey: "maya",
  }),
  routineCase({
    changes: [{ kind: "setWeekdayMinutes", minutes: 0, weekdays: [0] }],
    extraFacts: ["Não estuda aos domingos, passa o dia na igreja com a família"],
    id: "rotina-domingo-igreja",
    learnerKey: "lucas",
  }),
  routineCase({
    changes: [],
    id: "routine-time-of-day-only",
    learnerKey: "maya",
    requires: "7:30 AM",
  }),
  routineCase({
    changes: [{ kind: "setWeekdayMinutes", minutes: { max: 25, min: 0 }, weekdays: [6] }],
    id: "rotina-cursinho-sabado",
    learnerKey: "ana",
    requires: "cursinho aos sábados",
  }),
  routineCase({
    changes: [{ date: "2026-10-19", kind: "addLightWeek" }],
    extraFacts: ["Has exams at school the week of October 19"],
    id: "routine-school-exams-week",
    learnerKey: "maya",
  }),
  routineCase({
    changes: [{ date: "2026-10-12", kind: "addLightWeek" }],
    extraFacts: ["Viaja a trabalho na semana que começa em 12 de outubro"],
    id: "rotina-viagem-outubro",
    learnerKey: "lucas",
  }),
];
