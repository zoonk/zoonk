import "server-only";
import { type ExamEdition } from "../../../library/exams/blueprint-contract";
import { readLearnerExamContent } from "../../../library/exams/words/learner-exam";
import { getMockScoring, getPartialCredit, getWrongPenalty } from "../../scoring/mock-scoring";
import { type MockConditions } from "../mock-contract";
import { markPlannedItems } from "../mock-marking";
import { type MockCandidate, type MockPlan, countPlannedQuestions } from "../mock-plan";
import { listLeftOutChoices } from "../mock-unpicked";
import { type OwnedMock } from "./owned-mock";

export function getExamStartTime({
  day,
  edition,
}: {
  day: number | null;
  edition: ExamEdition | null;
}): string | null {
  const examDays = (edition?.dates ?? [])
    .filter((date) => date.kind === "exam")
    .toSorted((first, second) => first.date.localeCompare(second.date));

  const index = day === null ? 0 : day - 1;
  return (examDays[index] ?? examDays[0])?.startTime ?? null;
}

export function toPlannedConditions({
  bank,
  blueprint,
  goal,
  payload,
  plan,
  structure,
  unpicked,
}: Pick<OwnedMock, "blueprint" | "goal" | "structure" | "unpicked"> & {
  bank: { candidates: readonly MockCandidate[]; outline: MockPlan };
  payload?: OwnedMock["payload"];
  plan: MockPlan;
}): MockConditions {
  const edition = blueprint ? readLearnerExamContent(blueprint).edition : null;
  const written = payload?.checkpoint?.written === true;

  return {
    day: plan.day,
    examQuestions: countPlannedQuestions(bank.outline),
    fullLength: plan.fullLength,
    ...markPlannedItems({ candidates: bank.candidates, plan, structure }),
    ...(written && { pacing: "official" as const }),
    partialCredit: getPartialCredit(structure),
    purpose: "planned",
    reused: plan.reused,
    scoring: getMockScoring({ blueprint, goal, structure }),
    sections: plan.sections,
    shape: written ? { area: null, day: plan.day, kind: "written" } : null,
    shufflesOptions: true,
    startTime: getExamStartTime({ day: plan.day, edition }),
    timeZone: edition?.timeZone ?? null,
    timedOutSections: [],
    unpicked: written
      ? []
      : listLeftOutChoices({ day: plan.day, kind: plan.fullLength ? "full" : "half", unpicked }),
    wrongPenalty: getWrongPenalty(structure),
  };
}
