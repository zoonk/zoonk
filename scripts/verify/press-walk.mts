import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { type Page } from "@playwright/test";
import { safeAsync } from "../../packages/utils/src/error.ts";
import { pressThrough } from "../marketing/demo-step.mts";
import { type Finding } from "./checks.mts";
import {
  type Press,
  controlName,
  findOverlaps,
  overlapFindings,
  pressFindings,
  pressMoves,
  restoreMoves,
} from "./press-checks.mts";
import {
  type Frame,
  markMoved,
  markOverlaps,
  readFrame,
  readRegions,
  readTextLines,
  showMarks,
} from "./press-probe.mts";
import { screenshot } from "./screenshot.mts";
import { type Action, type Comparison, snapshotLayout } from "./states-probe.mts";

/**
 * With `--press`: what was pressed and judged, and what wasn't judged with why. A link would leave
 * the page and a submit button would send its form, so they're only held, never clicked. Another
 * button (`button`) is clicked to see what it opens, and one that opened nothing changed the screen
 * as it's meant to. A press that sent a request (`sent`) shows a failed save, since the walk aborted
 * it, not what a learner sees. A control was `missed` when an earlier press took it off the page.
 */
export type PressCoverage = {
  held: Record<"button" | "link" | "missed" | "sent" | "submit", string[]>;
  pressed: string[];
};

type Picture = { name: "after" | "before" | "overlap" } & ({ error: string } | { file: string });

export type PressRecord = { control: string; faults: string[]; pictures: Picture[] };

export type PressWalk = ReturnType<typeof pressWalk>;

type Pending = { after: Picture | null; number: number; press: Press | null };

const PICTURE_DIGITS = 2;

/** Only the overlap's marks: a press's moved boxes stay marked for its picture before. */
function clearOverlaps() {
  for (const element of document.querySelectorAll<HTMLElement>("[data-zoonk-overlap]")) {
    delete element.dataset.zoonkOverlap;
  }
}

/**
 * Judges the walk's presses on one page: each press against the screen before it, its undo
 * against the same screen, and every state it sees for text over text. A press inside what another
 * press opened (a choice in a dialog) is judged and undone before it, so presses stack.
 */
export function pressWalk(
  page: Page,
  { folder, reload }: { folder: string; reload: () => Promise<void> },
) {
  const coverage: PressCoverage = {
    held: { button: [], link: [], missed: [], sent: [], submit: [] },
    pressed: [],
  };

  const findings: Finding[] = [];
  const records: PressRecord[] = [];
  const overlapsSeen = new Set<string>();
  const pending: Pending[] = [];
  let pictured = 0;

  /** A press that led away, saved or opened nothing: its undo isn't judged either. */
  function leaveUnjudged(action: Action, why: keyof PressCoverage["held"]) {
    coverage.pressed.pop();
    coverage.held[why].push(controlName(action));
    pending.push({ after: null, number: 0, press: null });
  }

  async function picture(
    number: number,
    name: Picture["name"],
    targetId: string,
  ): Promise<Picture> {
    const file = join(folder, `${String(number).padStart(PICTURE_DIGITS, "0")}-${name}.png`);
    await page.evaluate(showMarks, { on: true, targetId });

    const { error } = await safeAsync(async () => {
      await mkdir(folder, { recursive: true });
      await screenshot(page, { path: file, scale: "css" });
    });

    await page.evaluate(showMarks, { on: false, targetId });
    return error ? { error: error.message, name } : { file, name };
  }

  /** Text over text on the screen as it is now, each pair reported once per load. */
  async function overlaps(state: string, targetId: string) {
    const found = findOverlaps(await page.evaluate(readTextLines)).filter(
      (overlap) => !overlapsSeen.has(`${overlap.a} | ${overlap.b}`),
    );

    if (found.length === 0) {
      return;
    }

    for (const overlap of found) {
      overlapsSeen.add(`${overlap.a} | ${overlap.b}`);
    }

    pictured += 1;

    await page.evaluate(
      markOverlaps,
      found.flatMap((overlap) => overlap.elements),
    );

    const shown = await picture(pictured, "overlap", targetId);

    await page.evaluate(clearOverlaps);

    const faults = overlapFindings(found, state);
    findings.push(...faults);

    records.push({
      control: state,
      faults: faults.map((fault) => fault.message),
      pictures: [shown],
    });
  }

  return {
    async begin(action: Action) {
      await page.evaluate(snapshotLayout, `press-${pending.length}`);
      coverage.pressed.push(controlName(action));
      return page.evaluate(readFrame);
    },
    coverage,
    findings,
    hold(action: Action, why: keyof PressCoverage["held"] | undefined = action.effect) {
      if (why) {
        coverage.held[why].push(controlName(action));
      }
    },
    leaveUnjudged,
    overlaps,
    async pressed(
      action: Action,
      {
        before,
        comparison,
        doing,
        sent,
      }: { before: Frame; comparison: Comparison; doing: string; sent: boolean },
    ) {
      if (sent) {
        leaveUnjudged(action, "sent");
        return;
      }

      const press: Press = {
        action,
        doing,
        frames: { after: await page.evaluate(readFrame), before },
        pressed: {
          ...comparison,
          ...(await page.evaluate(readRegions, {
            controls: action.controls,
            from: `press-${pending.length}`,
            targetId: action.id,
          })),
        },
        undone: null,
      };

      const moves = pressMoves(press);
      const failing = pressFindings(press).some((finding) => finding.level === "fail");
      let after: Picture | null = null;

      if (failing) {
        pictured += 1;

        await page.evaluate(
          markMoved,
          moves.map((change) => comparison.moved.indexOf(change)),
        );

        after = await picture(pictured, "after", action.id);
      }

      pending.push({ after, number: pictured, press });
      await overlaps(`after ${doing} ${controlName(action)}`, action.id);
    },
    async reachDemoStep() {
      if (new URL(page.url()).pathname.includes("/demo/")) {
        await pressThrough(page);
      }
    },
    records,
    /** The snapshot the next undo is compared with: the screen before its press. */
    undoFrom: () => `press-${pending.length - 1}`,
    async undone(comparison: Comparison | null) {
      const last = pending.pop();

      if (!last?.press) {
        return;
      }

      const press = { ...last.press, undone: comparison };
      const faults = pressFindings(press);
      findings.push(...faults);
      const failures = faults.filter((fault) => fault.level === "fail");

      // A press that failed isn't judged on its undo, but its picture before is taken only on the
      // screen it started from: an accordion that closed another section never gets it back.
      const restored = comparison !== null && restoreMoves(comparison).length === 0;

      if (failures.length > 0) {
        // Back on the screen before the press, the same elements outlined where they started.
        const before =
          last.after && restored ? await picture(last.number, "before", press.action.id) : null;

        records.push({
          control: `${press.doing} ${controlName(press.action)}`,
          faults: failures.map((fault) => fault.message),
          pictures: [before, last.after].filter((shot) => shot !== null),
        });
      }

      await page.evaluate(showMarks, { clear: true, on: false, targetId: press.action.id });

      if (!restored) {
        await reload();
      }
    },
    waiting: () => pending.length,
  };
}
