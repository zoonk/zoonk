import { join } from "node:path";
import { type Browser, type Locator, type Page } from "@playwright/test";
import { safeAsync } from "../../packages/utils/src/error.ts";
import { type Finding } from "./checks.mts";
import { pressKeys } from "./keys.mts";
import { type Target, slug } from "./measure.mts";
import { type Opened, type Pressing, openingAlbum, readScreen, unwalkedRows } from "./openings.mts";
/* oxlint-disable max-lines-per-function -- The walk acts on one page, one step at a time, and its steps share that page and its counters. */
import { installPageHelpers } from "./page-helpers.mts";
import { OVERLAY, closeOverlay, inspectPanel, overlayOpen } from "./panels.mts";
import { controlName } from "./press-checks.mts";
import { type PressCoverage, type PressRecord, pressWalk } from "./press-walk.mts";
import { stateLeads } from "./states-checks.mts";
import { LIST_LINKS, linksPastListStart } from "./states-lists.mts";
import {
  type Action,
  isMenuRow,
  isRadio,
  markActions,
  otherSelectedTabId,
  pickedIds,
  swallowNextClick,
} from "./states-probe.mts";
import { walkSteps } from "./states-step.mts";
import { settle } from "./states-wait.mts";
import { VIEWPORTS, type ViewportName } from "./viewports.mts";
import { type WriteGuard, guardWrites, loadPage } from "./walk-guard.mts";

export type WalkCoverage = {
  actionsTried: number;
  actionsSkipped: number;
  opened?: Opened[];
  panelsOpened: number;
  presses?: PressCoverage;
};

export type WalkReport = WalkCoverage & { findings: Finding[]; pressRecords: PressRecord[] };

/** A field's checks can wait for a pause in typing. */
const FIELD_SETTLE_MS = 700;
const STEP_SETTLE_MS = 300;
const ACT_TIMEOUT_MS = 2000;

async function click(element: Locator) {
  await element.click({ timeout: ACT_TIMEOUT_MS });
}

async function walk(
  page: Page,
  {
    guard,
    phone,
    press,
    url,
    capture,
  }: {
    guard: WriteGuard;
    phone: boolean;
    press?: Pressing;
    url: string;
    capture?: (page: Page, state: string) => Promise<void>;
  },
): Promise<WalkReport> {
  const coverage: WalkCoverage = { actionsSkipped: 0, actionsTried: 0, panelsOpened: 0 };

  const marked = (id: string) => page.locator(`[data-zoonk-act="${id}"]`).first();

  async function reload() {
    await loadPage(page, url, guard);
    await presses?.reachDemoStep();
    await page.evaluate(markActions, "body");
  }

  const presses = press ? pressWalk(page, { folder: `${press.folder}-presses`, reload }) : null;

  const album = press
    ? openingAlbum(page, { folder: `${press.folder}-opened`, seen: press.seen, size: press.size })
    : null;

  const { findings, finishes, step, steps } = walkSteps(page, { guard, presses, reload, url });

  const trail: string[] = [];
  const kinPressed = new Set<string>();

  /** Loads the page again when a press left it saying something else than it did `before`. */
  async function putBack(before: string) {
    if (page.url() !== url || (await overlayOpen(page)) || (await readScreen(page)) !== before) {
      await reload();
    }
  }

  async function field(action: Action, element: Locator) {
    const value = await element.inputValue().catch(() => "");
    await step(action, "focusing", async () => element.focus(), STEP_SETTLE_MS);
    await step(action, "typing a character in", async () => element.fill("a"), FIELD_SETTLE_MS);

    await step(
      action,
      "leaving",
      async () => element.evaluate((node) => node instanceof HTMLElement && node.blur()),
      FIELD_SETTLE_MS,
    );

    await element.fill(value).catch(() => null);
    await element.evaluate((node) => node instanceof HTMLElement && node.blur()).catch(() => null);
    await settle(page, STEP_SETTLE_MS);
  }

  async function pick(action: Action, element: Locator) {
    // A radio is put back by picking the one that was picked; anything else by tapping again.
    const radio = await element.evaluate(isRadio);

    const picked = await page.evaluate(pickedIds);

    await step(action, "picking", async () => click(element), STEP_SETTLE_MS, "press");

    await step(
      action,
      "unpicking",
      async () => {
        if (!radio) {
          await click(element);
          return;
        }

        for (const id of picked.filter((other) => other !== action.id)) {
          // oxlint-disable-next-line no-await-in-loop -- Each unpick is a click on the walk's one page, and the next reads what it left.
          await click(marked(id)).catch(() => null);
        }
      },
      STEP_SETTLE_MS,
      "undo",
    );
  }

  async function open(action: Action, element: Locator) {
    const before = album ? await readScreen(page) : "";
    trail.push(controlName(action));
    const tab = action.kind === "fold" && action.role === "tab";
    const selected = tab ? await element.evaluate(otherSelectedTabId) : null;
    const undo = tab ? actions.find((other) => other.id === selected) : action;

    await step(
      action,
      action.kind === "panel" ? "pressing" : "opening",
      async () => click(element),
      STEP_SETTLE_MS,
      "press",
    );

    const panel = await inspectPanel(page, phone, action.id);
    coverage.panelsOpened += panel ? 1 : 0;
    await capture?.(page, `opening ${action.id}`);
    await album?.picture(trail.join(" › "));
    const rows: Action[] = [];

    // One level in: the choices and fields in what just opened, such as a dialog's options.
    if (await overlayOpen(page)) {
      const inside = await page.evaluate(markActions, OVERLAY.replaceAll(":visible", ""));

      // A menu closes on its first row, so with --press its rows wait, and each opens it again.
      if (press && trail.length === 1) {
        rows.push(...unwalkedRows(press, action, inside));
      }

      const choices = inside.filter(
        (each) => each.kind !== "control" && each.kind !== "fold" && !(presses && isMenuRow(each)),
      );

      coverage.actionsSkipped += inside.length - choices.length - rows.length;

      for (const nested of choices) {
        // oxlint-disable-next-line no-await-in-loop -- The walk acts on its one page, one choice at a time, and measures what each moved.
        const finished = await act(nested);

        // oxlint-disable-next-line no-await-in-loop -- As above.
        if (!finished && !(await overlayOpen(page))) {
          // Judging what broke off loads the page again, which closes what holds the next choice.
          // oxlint-disable-next-line no-await-in-loop -- As above.
          await safeAsync(async () => openOverlay(action));
        }
      }
    }

    await step(
      action,
      "closing",
      async () => {
        const closed = await closeOverlay(page);

        if (!closed && !panel && (undo?.kind === "fold" || undo?.kind === "panel")) {
          await click(marked(undo.id));
        }

        return closed;
      },
      STEP_SETTLE_MS,
      "undo",
      panel,
    );

    for (const row of rows) {
      // oxlint-disable-next-line no-await-in-loop -- The walk acts on its one page, one row at a time.
      await attempt(row, async () => openRow(action, row));
      // oxlint-disable-next-line no-await-in-loop -- The next row starts from the page this one left.
      await putBack(before);
    }

    trail.pop();
  }

  async function openOverlay(action: Action) {
    await click(marked(action.id));
    await settle(page, STEP_SETTLE_MS);
    return page.evaluate(markActions, OVERLAY.replaceAll(":visible", ""));
  }

  async function openRow(menu: Action, row: Action) {
    await openOverlay(menu);
    coverage.actionsTried += 1;
    await open(row, marked(row.id));
  }

  /**
   * A button that doesn't say what it does is held like any control, then clicked, one of each kind,
   * since most forms open behind one. The guard aborts what it sends, and the page loads again when
   * the click changed it.
   */
  async function button(action: Action, element: Locator) {
    await control(action, element);
    const kin = action.kin ?? action.label;

    if (kinPressed.has(kin)) {
      presses?.hold(action);
      return;
    }

    kinPressed.add(kin);
    const before = await readScreen(page);
    await open(action, element);
    await putBack(before);
  }

  async function control(action: Action, element: Locator) {
    await step(
      action,
      "hovering",
      async () => element.hover({ timeout: ACT_TIMEOUT_MS }),
      STEP_SETTLE_MS,
    );

    const box = await element.boundingBox({ timeout: ACT_TIMEOUT_MS }).catch(() => null);

    if (!box) {
      return;
    }

    // Held, then released with its click swallowed, so a press never follows a link or submits.
    await page.evaluate(swallowNextClick);

    await step(
      action,
      "pressing",
      async () => {
        await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
        await page.mouse.down();
      },
      STEP_SETTLE_MS,
    );

    await page.mouse.up();
    await closeOverlay(page);
  }

  async function attempt(action: Action, run: () => Promise<void>) {
    const depth = trail.length;
    const finished = await finishes(action, run);
    trail.length = depth;
    return finished;
  }

  async function act(action: Action) {
    const element = marked(action.id);
    // The pointer leaves the last control first, so its hover ending isn't this step's change.
    await page.mouse.move(0, 0);
    await settle(page, STEP_SETTLE_MS);

    if (!(await element.isVisible().catch(() => false))) {
      coverage.actionsSkipped += 1;
      presses?.hold(action, "missed");
      return true;
    }

    coverage.actionsTried += 1;

    const clicks = presses !== null && action.effect === "button";

    if (action.kind === "control" && !clicks) {
      presses?.hold(action);
    }

    // A panel toggle is pressed only with --press: it folds a column away, which X3 leads to otherwise.
    const run = {
      control: clicks ? button : control,
      field,
      fold: open,
      overlay: open,
      panel: presses ? open : control,
      pick,
      search: field,
    }[action.kind];

    return attempt(action, async () => run(action, element));
  }

  await presses?.reachDemoStep();
  await presses?.overlaps("at rest", "");

  const actions = await page.evaluate(markActions, "body");
  const alike = new Set(await page.evaluate(linksPastListStart, LIST_LINKS));
  coverage.actionsSkipped += alike.size;

  for (const action of actions.filter(({ id }) => !alike.has(id))) {
    // oxlint-disable-next-line no-await-in-loop -- The walk acts on its one page, one action at a time, and measures what each moved.
    await act(action);
  }

  return {
    ...coverage,
    findings: [...findings, ...(presses?.findings ?? []), ...stateLeads(steps)],
    opened: album?.opened,
    pressRecords: presses?.records ?? [],
    presses: presses?.coverage,
  };
}

/**
 * Tries what a person tries on a page (focus and type in each field, pick each choice, open and
 * close each fold, menu, tab and dialog, hover and press each control) in a page of its own, so the
 * load's measurements never see it, and leads to what jumped (X3). With `press` it also clicks each
 * plain button and menu row, and pictures what opens.
 */
export async function walkStates(
  target: Target,
  {
    path,
    press,
    viewport,
    capture,
  }: {
    path: string;
    /**
     * With `--press`, the browser to press in, where every press is judged and what it opens
     * pictured, and the menus and pictures the run has seen so far.
     */
    press?: { browser: Browser; seen: Set<string> };
    viewport: ViewportName;
    capture?: (page: Page, state: string) => Promise<void>;
  },
): Promise<WalkReport> {
  const context = await (press?.browser ?? target.browser).newContext({
    ...VIEWPORTS[viewport],
    storageState: target.storageState,
  });

  await context.addInitScript(installPageHelpers);
  const page = await context.newPage();
  page.on("dialog", (dialog) => void dialog.dismiss());

  const guard = await guardWrites(page, target.storageState);

  try {
    const url = new URL(path, target.baseUrl).toString();
    await loadPage(page, url, guard);
    await capture?.(page, "page");
    const { shortcuts } = target;
    const keys = viewport === "laptop" && shortcuts ? await pressKeys(page, url, shortcuts) : [];

    const walked = await walk(page, {
      capture,
      guard,
      phone: viewport === "phone",
      press: press && {
        folder: join(target.out, slug(path), viewport),
        seen: press.seen,
        size: viewport,
      },
      url: page.url(),
    });

    return { ...walked, findings: [...keys, ...walked.findings] };
  } finally {
    await context.close();
  }
}
