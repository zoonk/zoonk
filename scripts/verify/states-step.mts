import { type Page } from "@playwright/test";
import { safeAsync } from "../../packages/utils/src/error.ts";
import { type Finding } from "./checks.mts";
import { focusCameBack, type inspectPanel, overlayOpen, panelFindings } from "./panels.mts";
import { type Frame } from "./press-probe.mts";
import { type PressWalk } from "./press-walk.mts";
import { SCENARIOS } from "./scenarios/scenarios.mts";
import { type Action, type Comparison, compareLayout, snapshotLayout } from "./states-probe.mts";
import { settle } from "./states-wait.mts";
import { type WriteGuard } from "./walk-guard.mts";

/** Every anchor a scenario declares: the walk never excuses one for holding what changed. */
const ANCHORS = [
  ...new Set(
    SCENARIOS.flatMap((scenario) => scenario.anchors.flatMap((anchor) => anchor.web ?? [])),
  ),
].join(", ");

/**
 * What one step did, in the words of a lead ("typing a character in", "opening"), and whether the
 * walk blocked a write it sent, so the screen shows what a failed save shows.
 */
export type Step = { action: Action; blocked: boolean; comparison: Comparison; doing: string };

/** Does one thing to the page and compares the screen before and after it. */
export function walkSteps(
  page: Page,
  {
    guard,
    presses,
    reload,
    url,
  }: { guard: WriteGuard; presses: PressWalk | null; reload: () => Promise<void>; url: string },
) {
  const steps: Step[] = [];
  const findings: Finding[] = [];

  async function judgePress(
    action: Action,
    press: {
      before: Frame;
      comparison: Comparison;
      doing: string;
      left: boolean;
      opened: boolean;
      sent: boolean;
    },
  ) {
    if (press.left) {
      presses?.leaveUnjudged(action, "link");
    } else if (action.kind !== "control") {
      await presses?.pressed(action, press);
    } else if (press.opened) {
      await presses?.pressed({ ...action, kind: "overlay" }, press);
    } else {
      // What a plain button changed without opening anything is what it's for.
      presses?.leaveUnjudged(action, press.sent ? "sent" : "button");
    }
  }

  async function step(
    action: Action,
    doing: string,
    perform: () => Promise<unknown>,
    ms: number,
    phase?: "press" | "undo",
    closingPanel?: Awaited<ReturnType<typeof inspectPanel>>,
  ) {
    const judged = presses ? phase : undefined;
    const before = judged === "press" ? await presses?.begin(action) : undefined;
    const from = judged === "undo" ? (presses?.undoFrom() ?? "step") : "step";
    await page.evaluate(snapshotLayout, "step");
    const writes = guard.blocked();
    const performed = await perform();
    await settle(page, ms);

    const comparison = await page.evaluate(compareLayout, {
      anchors: ANCHORS,
      from,
      targetId: action.id,
    });

    // A judged press is held to the press rules instead of X3's leads.
    if (!judged) {
      steps.push({ action, blocked: guard.blocked() > writes, comparison, doing });
    }

    if (closingPanel) {
      findings.push(
        ...panelFindings({
          ...closingPanel,
          focusBack: performed ? await focusCameBack(page, action.id, action.returnTo) : null,
        }),
      );
    }

    const left = page.url() !== url;
    const opened = await overlayOpen(page);

    if (left) {
      await reload();
    }

    const sent = guard.blocked() > writes;

    if (judged === "press" && before) {
      await judgePress(action, { before, comparison, doing, left, opened, sent });
    } else if (judged === "undo") {
      // An undo that saves shows a failed save, so only the press it undoes is judged.
      await presses?.undone(left || sent ? null : comparison);
    }
  }

  /** Whether it ran to its end. One that breaks off is a warning, and the presses it left waiting are judged. */
  async function finishes(action: Action, run: () => Promise<void>) {
    const waiting = presses?.waiting() ?? 0;
    const { error } = await safeAsync(run);

    if (!error) {
      return true;
    }

    findings.push({
      check: "Walk: action incomplete",
      level: "warn",
      message: `${action.label}: ${error.message}`,
    });

    for (let left = (presses?.waiting() ?? 0) - waiting; left > 0; left -= 1) {
      // oxlint-disable-next-line no-await-in-loop -- Each press is judged on the walk's one page, the last one first.
      await presses?.undone(null);
    }

    return false;
  }

  return { findings, finishes, step, steps };
}
