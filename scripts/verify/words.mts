import { type Finding } from "./checks.mts";

/** Zoonk-design's Words budget, as leads for a designer: none of them fails a run. */
export const WORD_BUDGET = {
  /** Text elements before an action, through the first main block when the action is pinned. */
  aboveAction: 4,
  buttonWords: 3,
  /** Words on a page with a main action, which asks the learner to decide. */
  decisionWords: 60,
  /** Words gained since the baseline, as a share. */
  growth: 0.2,
  stringWords: 20,
};

type PagePlace = {
  /** Enabled filled buttons in `main`, outside the bar, an overlay, a notice or a box's own field. */
  primaryOutsideBar?: string[];
  /** The one of them that is the screen's main action: the bar holds none, and it's in no section or row of the page. */
  unpinned?: string | null;
  /** Whether the one main action is pinned (fixed or sticky) in the screen's lower half; null without exactly one. */
  actionPinned: boolean | null;
  /**
   * Null without a page header, or inside task and onboarding frames. `bare` is a bar that holds
   * nothing at this size (shorter than a control), whose title takes the bar's row.
   */
  titleTop: { actual: number; bare: boolean; expected: number | null } | null;
};

export type PageText = PagePlace & {
  publicSurface?: boolean;
  aboveAction: number | null;
  action: string | null;
  buttons: string[];
  text: string;
};

export type PageWords = PagePlace & {
  aboveAction: number | null;
  action: string | null;
  kind: PageKind;
  longestButton: string | null;
  words: number;
};

/**
 * Runs in the browser, so it reads nothing outside itself (`probe.mts`). A button is drawn with
 * the design system's `buttonVariants` (its `group/button` class) and isn't underlined like a link.
 * The title is the main region's first `h1`, or the region's start without one; a main action
 * carries `data-enter`. A text element has its own text and isn't inside another one counted.
 */
export function readWords(): PageText {
  const { shown, pixels } = globalThis.zoonkPage;
  const main = document.querySelector("main") ?? document.body;
  const all = [...document.body.querySelectorAll("*")];
  const primary = getComputedStyle(document.documentElement).getPropertyValue("--primary").trim();
  const swatch = document.createElement("span");
  swatch.style.cssText = "position:fixed;visibility:hidden;pointer-events:none;width:0;height:0";
  swatch.style.backgroundColor = primary;
  document.body.append(swatch);
  const color = getComputedStyle(swatch).backgroundColor;

  const primaryColor =
    primary && !["transparent", "rgba(0, 0, 0, 0)"].includes(color) ? color : null;

  swatch.remove();

  const buttons = [...document.querySelectorAll<HTMLElement>(String.raw`.group\/button`)].filter(
    (button) => shown(button) && !getComputedStyle(button).textDecorationLine.includes("underline"),
  );

  const title = [...main.querySelectorAll("h1")].find((heading) => shown(heading)) ?? null;
  const start = all.indexOf(title ?? main);

  const scope = main.closest("[data-slot=task-frame]") ?? main;

  const actions = [...scope.querySelectorAll<HTMLElement>("[data-enter]")].filter((element) =>
    shown(element),
  );

  const action = actions.find((button) => all.indexOf(button) > start) ?? null;

  function titlePlace(): PagePlace["titleTop"] {
    if (!title || title.closest("[data-slot=task-frame], [data-slot=onboarding-frame]")) {
      return null;
    }

    const header = title.closest(
      "[data-slot=page-header-content], [data-slot=page-header], [data-slot=detail-hero], header",
    );

    if (!header) {
      return null;
    }

    const frame = title.closest("[data-slot=learn-shell-content]") ?? main;

    const bar = [...frame.querySelectorAll("[data-slot=page-top-bar]")].find((element) =>
      shown(element),
    );

    const style = getComputedStyle(header);
    const barHeight = bar?.getBoundingClientRect().height ?? 0;
    // A bar with a row holds a 44 px control; one that holds nothing keeps only its top room.
    const rowHeight = 44;

    return {
      actual: title.getBoundingClientRect().top - frame.getBoundingClientRect().top,
      bare: bar !== undefined && barHeight < rowHeight,
      expected: bar
        ? bar.getBoundingClientRect().height +
          pixels(style.paddingTop) +
          pixels(style.borderTopWidth)
        : null,
    };
  }

  function pinned(element: Element) {
    const box = element.getBoundingClientRect();

    if (box.top < 0 || box.bottom > innerHeight) {
      return false;
    }

    for (let current: Element | null = element; current; current = current.parentElement) {
      const style = getComputedStyle(current);

      if (["fixed", "sticky"].includes(style.position)) {
        // At the screen's bottom, or on what's docked there (a phone's tab bar), which `bottom` holds.
        const end = innerHeight - current.getBoundingClientRect().bottom - pixels(style.bottom);
        return Math.abs(end) <= 1;
      }
    }

    return false;
  }

  function beforeAction(button: HTMLElement | null) {
    if (!button) {
      return [];
    }

    const bar = button.closest("[data-slot=bottom-bar]");

    const first = main.firstElementChild;
    const block = first && first !== title && first.contains(title) ? first : main;

    const last =
      bar && pinned(bar) && pinned(button)
        ? all.indexOf(block) + block.querySelectorAll("*").length + 1
        : all.indexOf(button);

    return all
      .slice(start + 1, last)
      .filter(
        (element) =>
          !element.closest("[data-slot=bottom-bar]") &&
          !title?.contains(element) &&
          !element.contains(button) &&
          [...element.childNodes].some(
            (node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim(),
          ) &&
          shown(element),
      );
  }

  const between = beforeAction(action);

  const isPrimary = (button: HTMLElement) =>
    button.classList.contains("bg-primary") ||
    (primaryColor !== null && getComputedStyle(button).backgroundColor === primaryColor);

  const filled = [...main.querySelectorAll<HTMLElement>("button, a")].filter(
    (button) =>
      shown(button) &&
      isPrimary(button) &&
      !button.matches(":disabled, [aria-disabled=true]:not([aria-busy=true])"),
  );

  const loose = filled.filter(
    (button) =>
      !button.closest(
        "[data-slot=bottom-bar], [data-slot=goal-field], [role=dialog], [role=alertdialog], [role=menu], [role=listbox], [data-slot*=notice], [data-slot^=suggestion]",
      ),
  );

  // A bar may sit beside `main`, as a company page's step draws it.
  const inBar = [
    ...document.querySelectorAll<HTMLElement>("[data-slot=bottom-bar] :is(button, a)"),
  ].filter((button) => shown(button) && isPrimary(button));

  const unpinned =
    inBar.length > 0
      ? inBar.find((button) => !pinned(button))
      : loose.find((button) => !button.closest("section:not([data-slot=onboarding-column]), li"));

  const [only] = actions;
  const bar = only?.closest("[data-slot=bottom-bar]");

  return {
    aboveAction: action
      ? between.filter(
          (element, index) => !between.slice(0, index).some((outer) => outer.contains(element)),
        ).length
      : null,
    action: action ? globalThis.zoonkPage.label(action, true) : null,
    actionPinned: actions.length === 1 && only ? Boolean(bar && pinned(bar) && pinned(only)) : null,
    buttons: buttons.map((button) => globalThis.zoonkPage.label(button, true)).filter(Boolean),
    primaryOutsideBar: loose.map((button) => globalThis.zoonkPage.label(button, true)),
    publicSurface: main.closest("[data-slot=public-page]") !== null,
    // oxlint-disable-next-line unicorn/prefer-dom-node-text-content -- Only `innerText` skips hidden text (`display: none`), which `textContent` would count.
    text: main.innerText,
    titleTop: titlePlace(),
    unpinned: unpinned ? globalThis.zoonkPage.label(unpinned, true) : null,
  };
}

/**
 * The budget is for the product's own screens. Long-form pages (a lesson's text, the legal pages)
 * are read, not decided on, and marketing pages (the landing page, the catalog, pricing, shared
 * links, the blog) are for visitors deciding whether to try Zoonk: both report their counts
 * without leads.
 */
export type PageKind = "app" | "long-form" | "marketing";

const LONG_FORM_PATH =
  /^(?:\/[a-z]{2})?\/(?:commercial-disclosure|learn\/[^/?#]+|privacy|terms)(?:[/?#]|$)|\/l\/[^/?#]+\/?(?:[?#]|$)/u;

const MARKETING_PATH =
  /^(?:\/[a-z]{2})?(?:\/?(?:[?#]|$)|\/(?:b|blog|c|courses|features|plan-link|pricing|solutions)(?:[/?#]|$))/u;

export function pageKind(app: string, path: string): PageKind {
  if (LONG_FORM_PATH.test(path)) {
    return "long-form";
  }

  return app === "blog" ||
    app === "brands" ||
    app === "people" ||
    app === "teams" ||
    (app === "playground" && /^\/design(?:[/?#]|$)/u.test(path)) ||
    (app === "main" && MARKETING_PATH.test(path))
    ? "marketing"
    : "app";
}

/** A word has a letter or a digit, so a dot, a dash or an arrow between words isn't one. */
export function countWords(text: string): number {
  return text.split(/\s+/u).filter((word) => /[\p{L}\p{N}]/u.test(word)).length;
}

export function summarizeWords(page: PageText, kind: PageKind): PageWords {
  const longestButton = page.buttons.reduce<string | null>(
    (longest, label) =>
      longest === null || countWords(label) > countWords(longest) ? label : longest,
    null,
  );

  return {
    ...(page.primaryOutsideBar ? { primaryOutsideBar: page.primaryOutsideBar } : {}),
    aboveAction: page.aboveAction,
    action: page.action,
    actionPinned: page.actionPinned,
    kind: page.publicSurface && kind === "app" ? "marketing" : kind,
    longestButton,
    titleTop: page.titleTop,
    ...(page.unpinned ? { unpinned: page.unpinned } : {}),
    words: countWords(page.text),
  };
}

/** Shared page headers use the drawn bar; task and centered form tops have their own placement. */
export function titleTopFindings(page: PageWords): Finding[] {
  if (page.kind !== "app" || !page.titleTop) {
    return [];
  }

  const { actual, expected } = page.titleTop;

  if (expected === null) {
    return [
      {
        check: "E8 page top",
        level: "warn",
        message: "the page title has no visible shared page-top-bar",
      },
    ];
  }

  const rounding = 1;

  return Math.abs(actual - expected) > rounding
    ? [
        {
          check: "E8 page top",
          level: "warn",
          message: `the title starts ${actual} px below the page frame's top; its page-top-bar expects ${expected} px`,
          unit: "px",
          value: actual - expected,
        },
      ]
    : [];
}

export function wordFindings(page: PageWords): Finding[] {
  const budgeted = page.kind === "app" && page.aboveAction !== null;

  return [
    ...(budgeted && (page.aboveAction ?? 0) > WORD_BUDGET.aboveAction
      ? [
          {
            check: "text before the action",
            level: "warn" as const,
            message: `over ${WORD_BUDGET.aboveAction} text elements before the main action: which could a mark, a number or a meter say, and which would a learner miss?`,
            value: page.aboveAction ?? 0,
          },
        ]
      : []),
    ...(budgeted && page.words > WORD_BUDGET.decisionWords
      ? [
          {
            check: "words",
            level: "warn" as const,
            message: `over ${WORD_BUDGET.decisionWords} words on a page that asks for a decision`,
            unit: "words",
            value: page.words,
          },
        ]
      : []),
    ...(page.kind !== "marketing" &&
    page.longestButton &&
    countWords(page.longestButton) > WORD_BUDGET.buttonWords
      ? [
          {
            check: "button label",
            level: "warn" as const,
            message: `"${page.longestButton}" is over ${WORD_BUDGET.buttonWords} words`,
          },
        ]
      : []),
  ];
}

const PERCENT = 100;

export function wordGrowth(was: PageWords | undefined, now: PageWords): Finding[] {
  if (
    !was ||
    was.words === 0 ||
    now.kind !== "app" ||
    now.words <= was.words * (1 + WORD_BUDGET.growth)
  ) {
    return [];
  }

  return [
    {
      check: "words",
      level: "warn",
      message: `grew by more than ${WORD_BUDGET.growth * PERCENT}% since the baseline: does a learner need what was added?`,
      unit: "%",
      value: Math.round((now.words / was.words - 1) * PERCENT),
    },
  ];
}
