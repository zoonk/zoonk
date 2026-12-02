import { cleanup } from "@testing-library/react";
import { type PlanPhaseView } from "@zoonk/core/plans/plan-view-contract";
import { afterEach, describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { PhaseName } from "../../../learn/src/journey/path-phase-row";
import { ReasonText } from "../../../learn/src/syllabus/topic-note";
import { render } from "../_test-utils/render";

const goal = { kind: "learn" };

vi.mock("../../../learn/src/plan/plan-context", () => ({
  usePlanScreen: () => ({ goal, plan: { access: { mocksRequirePlus: false } } }),
}));

const PHASE: PlanPhaseView = {
  challengeLeftOut: true,
  chapterCount: 1,
  chapters: [],
  checkpoint: null,
  endDate: null,
  hours: 1,
  index: 0,
  kind: "learn",
  leftOut: [],
  lessonsDone: 0,
  lessonsTotal: 3,
  milestone: null,
  mocks: { count: 0, nextDate: null },
  name: "Waves",
  notPlannedReason: null,
  short: null,
  startDate: null,
  state: "current",
};

describe("calls with partial or empty days", () => {
  afterEach(cleanup);

  it.each(["learn", "language"] as const)("names only the omitted %s event", async (kind) => {
    goal.kind = kind;
    render(<PhaseName phase={PHASE} open={false} />);

    await expect
      .element(
        page.getByText(
          kind === "language" ? "The call isn't in your plan" : "The Trickster isn't in your plan",
        ),
      )
      .toBeVisible();

    expect(page.getByText("Not in your plan · your time doesn't cover it").query()).toBeNull();
  });

  it("names a phase the learner already knows", async () => {
    render(<ReasonText isModule={false} reason="known" />);
    await expect.element(page.getByText("Skipped · you already know it")).toBeVisible();
  });
});
