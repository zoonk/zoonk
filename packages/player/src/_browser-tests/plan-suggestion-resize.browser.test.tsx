import { cleanup } from "@testing-library/react";
import { type PathChangeView, type PlanPathView } from "@zoonk/core/plans/plan-path-view-contract";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { type PlanActions, PlanScreenProvider } from "../../../learn/src/plan/plan-context";
import { PlanEditor } from "../../../learn/src/plan/plan-editor";
import {
  PlanSuggestionProvider,
  PlanSuggestionSlot,
} from "../../../learn/src/plan/plan-suggestion";
import { atViewport } from "../_test-utils/browser-viewport";
import {
  COURSE_GOAL,
  EXAM_GOAL,
  EXAM_PLAN,
  PATH_PLAN,
  holdPlanChange,
} from "../_test-utils/path-plan";
import { render } from "../_test-utils/render";

const PHONE = { height: 844, width: 390 };
const TABLET = { height: 900, width: 1024 };
const LAPTOP = { height: 900, width: 1440 };

const FINISHED_PLAN: PlanPathView = {
  ...PATH_PLAN,
  next: {
    goalId: PATH_PLAN.goalId,
    kind: "level",
    level: "intermediate",
    startedGoalId: null,
    title: "Intermediate Spanish",
  },
  state: "finished",
};

function isSidePanelShown(): boolean {
  return document.querySelector("[data-slot='side-panel-content']") !== null;
}

/** The Plan draws its suggestion twice: in the column below 72rem, in the aside from there. */
function renderPlanSlots() {
  const held = Promise.withResolvers<boolean>();
  const startNextLevel = vi.fn(() => held.promise);
  const { actions } = holdPlanChange();

  const screen = (plan: PlanPathView) => (
    <PlanScreenProvider value={{ actions, goal: COURSE_GOAL, plan, shareHref: "/plan" }}>
      <PlanSuggestionProvider
        host={{ certificates: null, courseHref: () => "/course", startNextLevel }}
      >
        <PlanSuggestionSlot className="hidden min-[72rem]:block" />
        <PlanSuggestionSlot className="min-[72rem]:hidden" />
      </PlanSuggestionProvider>
    </PlanScreenProvider>
  );

  const mounted = render(screen(FINISHED_PLAN));

  return {
    release: (started: boolean) => held.resolve(started),
    /** The same screen showing another plan, as switching goals does. */
    show: (plan: PlanPathView) => mounted.rerender(screen(plan)),
    startNextLevel,
  };
}

/** The one the learner sees: the other copy is in the DOM, hidden at this width. */
function shownButton(name: string): Element | undefined {
  return page
    .getByRole("button", { name })
    .elements()
    .find((element) => element.checkVisibility());
}

function isBusy(name: string): boolean {
  return shownButton(name)?.getAttribute("aria-busy") === "true";
}

async function press(name: string) {
  await expect.poll(() => shownButton(name)).toBeDefined();

  const button = shownButton(name);

  if (button instanceof HTMLElement) {
    await userEvent.click(button);
  }
}

/** The editor's Exam date row opens the date in a sheet of its own. */
async function saveExamDate() {
  const day = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

  await press("Exam date");
  await page.getByLabelText("Exam date").and(page.getByRole("textbox")).fill(day);
  await press("Save");
}

describe("a request on the Plan through a resize", () => {
  afterEach(cleanup);

  it(`keeps "Keep going" busy in the copy the resize shows and starts once`, async () => {
    await atViewport(LAPTOP, async () => {
      const held = renderPlanSlots();

      try {
        await press("Keep going");

        await expect.poll(() => held.startNextLevel).toHaveBeenCalledOnce();

        await page.viewport(PHONE.width, PHONE.height);

        await expect.poll(() => isBusy("Keep going")).toBe(true);
      } finally {
        held.release(true);
      }

      await expect.poll(() => isBusy("Keep going")).toBe(false);
      expect(held.startNextLevel).toHaveBeenCalledOnce();
    });
  });

  it("keeps the exam date's Save busy in the frame the resize brings and saves once", async () => {
    await atViewport(TABLET, async () => {
      const held = holdPlanChange();

      render(
        <PlanScreenProvider
          value={{ actions: held.actions, goal: EXAM_GOAL, plan: EXAM_PLAN, shareHref: "/plan" }}
        >
          <PlanEditor onOpenChange={vi.fn()} open />
        </PlanScreenProvider>,
      );

      await saveExamDate();

      await expect.poll(() => held.change).toHaveBeenCalledOnce();

      await page.viewport(PHONE.width, PHONE.height);

      await expect.poll(isSidePanelShown).toBe(false);
      await expect.poll(() => isBusy("Save")).toBe(true);

      held.releaseChange();

      await expect.poll(() => isBusy("Save")).toBe(false);
      expect(held.change).toHaveBeenCalledOnce();
    });
  });
});

/** An applied change the learner can undo, as a save in the editor reports it. */
function editorChange(id: string): PathChangeView {
  return {
    canApply: false,
    canUndo: true,
    createdAt: "2026-11-15",
    effect: null,
    id,
    kind: "manual",
    lessonsKnown: 0,
    officialDate: null,
    operations: [{ fullCourse: true, kind: "setFullCourse" }],
    quote: null,
    reason: null,
    source: "learner",
    status: "applied",
  };
}

describe("the Plan's requests belong to its screen", () => {
  afterEach(cleanup);

  it("shows another goal's Plan nothing of a request still running on the first", async () => {
    await atViewport(LAPTOP, async () => {
      const held = renderPlanSlots();
      await press("Keep going");

      await expect.poll(() => isBusy("Keep going")).toBe(true);

      held.show({ ...FINISHED_PLAN, goalId: "another-goal", planId: "another-plan" });

      await expect.poll(() => isBusy("Keep going")).toBe(false);

      held.release(true);
    });
  });

  it("keeps a reopened editor's own Undo when a save from before it closed lands", async () => {
    await atViewport(LAPTOP, async () => {
      const earlier = Promise.withResolvers<Awaited<ReturnType<PlanActions["change"]>>>();
      const current = Promise.withResolvers<Awaited<ReturnType<PlanActions["change"]>>>();

      const change = vi
        .fn<PlanActions["change"]>()
        .mockImplementationOnce(() => earlier.promise)
        .mockImplementationOnce(() => current.promise);

      const decide = vi.fn<PlanActions["decide"]>(async () => "saved");
      const { actions } = holdPlanChange({ change, decide });

      function Screen() {
        const [open, setOpen] = useState(false);

        return (
          <PlanScreenProvider
            value={{ actions, goal: EXAM_GOAL, plan: EXAM_PLAN, shareHref: "/plan" }}
          >
            <button onClick={() => setOpen(true)} type="button">
              Open editor
            </button>
            <PlanEditor onOpenChange={setOpen} open={open} />
          </PlanScreenProvider>
        );
      }

      render(<Screen />);
      await press("Open editor");
      await saveExamDate();

      await expect.poll(() => change).toHaveBeenCalledOnce();

      await userEvent.keyboard("{Escape}");
      await userEvent.keyboard("{Escape}");

      await expect.poll(() => page.getByRole("dialog").elements()).toHaveLength(0);

      await press("Open editor");

      await expect.poll(isSidePanelShown).toBe(true);

      await page.getByRole("switch", { name: "Keep studying after the exam" }).click();

      await expect.poll(() => change).toHaveBeenCalledTimes(2);

      // React shows a transition's updates once every running action is done, so this opening's
      // answer only shows after the earlier one lands: answered first, it is overwritten unless
      // the earlier one is dropped. The macrotask lets this one's answer run before.
      current.resolve({ change: editorChange("made-in-this-opening"), status: "applied" });
      await current.promise;

      await new Promise((resolve) => {
        setTimeout(resolve, 0);
      });

      earlier.resolve({ change: editorChange("made-before-closing"), status: "applied" });
      await earlier.promise;

      await new Promise((resolve) => {
        setTimeout(resolve, 0);
      });

      await press("Undo");

      await expect.poll(() => decide).toHaveBeenCalledOnce();
      expect(decide).toHaveBeenCalledWith({ changeId: "made-in-this-opening", status: "undone" });
    });
  });
});
