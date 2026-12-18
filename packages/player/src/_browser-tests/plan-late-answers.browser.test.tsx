import { type PlanPathView } from "@zoonk/core/plans/plan-path-view-contract";
import { Toaster } from "@zoonk/ui/components/toast";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { PlanBasesSheet, useBasesSheet } from "../../../learn/src/plan/plan-bases-sheet";
import {
  type PlanActions,
  type PlanGoal,
  PlanScreenProvider,
} from "../../../learn/src/plan/plan-context";
import { PlanEditor } from "../../../learn/src/plan/plan-editor";
import { atViewport } from "../_test-utils/browser-viewport";
import { COURSE_GOAL, PATH_PLAN, holdPlanChange } from "../_test-utils/path-plan";
import { render } from "../_test-utils/render";

const PHONE = { height: 844, width: 390 };

function renderPlan(
  children: React.ReactNode,
  { goal = COURSE_GOAL, ...overrides }: Partial<PlanActions> & { goal?: PlanGoal } = {},
) {
  const held = holdPlanChange(overrides);

  const screenFor = (plan: PlanPathView) => (
    <PlanScreenProvider value={{ actions: held.actions, goal, plan, shareHref: "/plan" }}>
      {children}
    </PlanScreenProvider>
  );

  const screen = render(screenFor(PATH_PLAN));

  return { ...held, screen, showPlan: (plan: PlanPathView) => screen.rerender(screenFor(plan)) };
}

function BasesSheetHost() {
  const { bases } = PATH_PLAN;
  const { open, setOpen, show } = useBasesSheet();

  return (
    <>
      <button onClick={show} type="button">
        Open prerequisites
      </button>
      <output>{open ? "Sheet open" : "Sheet closed"}</output>
      {bases && <PlanBasesSheet bases={bases} onOpenChange={setOpen} open={open} />}
    </>
  );
}

async function settle() {
  await new Promise((resolve) => {
    setTimeout(resolve, 100);
  });
}

function AudienceEditor() {
  const [open, setOpen] = useState(true);

  return (
    <>
      <PlanEditor onOpenChange={setOpen} open={open} section="audience" />
      <Toaster />
    </>
  );
}

describe("the plan editor's audience", () => {
  it("does not show a rebuild retry failure after the editor closes", async () => {
    const held = Promise.withResolvers<boolean>();
    const retry = vi.fn(() => held.promise);

    const { screen } = renderPlan(<AudienceEditor />, {
      goal: {
        ...COURSE_GOAL,
        audience: {
          built: "practitioner",
          choice: "general",
          onChange: async () => ({ onboardingMissions: null }),
          onRetry: retry,
          rebuild: "failed",
          switching: "general",
        },
      },
    });

    await page.getByRole("button", { name: "Try again" }).click();

    await expect.poll(() => retry).toHaveBeenCalledOnce();

    await page.getByRole("button", { name: "Close" }).click();

    await expect.element(page.getByRole("dialog")).not.toBeInTheDocument();

    held.resolve(false);
    await settle();

    expect(document.querySelector("[data-slot=toast-title]")).toBeNull();

    screen.unmount();
  });
});

async function reopenBases() {
  await page.getByRole("button", { name: "Close" }).click();

  await expect.element(page.getByText("Sheet closed")).toBeInTheDocument();

  await page.getByRole("button", { name: "Open prerequisites" }).click();
}

describe("the Plan's prerequisites sheet", () => {
  it("stays open when a save the learner closed answers after they open it again", async () => {
    await atViewport(PHONE, async () => {
      const held = renderPlan(<BasesSheetHost />, {
        preview: async () => ({
          effect: { lessonsAdded: 11, lessonsRemoved: 0, topics: [] },
          ready: true,
          unchanged: false,
        }),
      });

      await page.getByRole("button", { name: "Open prerequisites" }).click();
      await page.getByText("Every lesson").click();

      await expect.element(page.getByRole("dialog").getByText("+11 lessons")).toBeVisible();

      await page.getByRole("button", { name: "Save" }).click();

      await expect
        .poll(() => held.change)
        .toHaveBeenCalledExactlyOnceWith([
          { choices: [{ choice: "deep", skillId: "fractions" }], kind: "setBaseChoices" },
        ]);

      await reopenBases();

      await expect.element(page.getByText("Sheet open")).toBeInTheDocument();

      held.releaseChange();
      await settle();

      expect(page.getByText("Sheet closed").query()).toBeNull();

      held.screen.unmount();
    });
  });
});

function recommended(label: string) {
  return page.getByRole("radio", { name: new RegExp(`${label}.*Recommended`, "u") });
}

describe("the prerequisites recommendation", () => {
  it("asks again once the plan it was about changed", async () => {
    await atViewport(PHONE, async () => {
      const adviseOnBases = vi
        .fn<PlanActions["adviseOnBases"]>()
        .mockResolvedValueOnce({ ready: true, recommended: "essential" })
        .mockResolvedValueOnce({ ready: true, recommended: null });

      const held = renderPlan(<BasesSheetHost />, { adviseOnBases });
      await page.getByRole("button", { name: "Open prerequisites" }).click();

      await expect.element(recommended("First lessons only")).toBeVisible();

      held.showPlan({
        ...PATH_PLAN,
        steering: { ...PATH_PLAN.steering, difficultyBias: "harder" },
      });

      await reopenBases();

      await expect.poll(() => adviseOnBases.mock.calls.length).toBe(2);
      await expect.element(recommended("First lessons only")).not.toBeInTheDocument();

      held.screen.unmount();
    });
  });

  it("sends no second request on a reopen while the first is still out, however long", async () => {
    await atViewport(PHONE, async () => {
      const adviseOnBases = vi.fn<PlanActions["adviseOnBases"]>(() => new Promise(() => {}));
      const held = renderPlan(<BasesSheetHost />, { adviseOnBases });

      vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
      await page.getByRole("button", { name: "Open prerequisites" }).click();

      await expect.poll(() => adviseOnBases).toHaveBeenCalledOnce();

      await vi.advanceTimersByTimeAsync(60_000);
      vi.useRealTimers();

      await reopenBases();

      await expect.element(page.getByText("Sheet open")).toBeInTheDocument();

      await settle();

      expect(adviseOnBases).toHaveBeenCalledOnce();

      held.screen.unmount();
    });
  });
});
