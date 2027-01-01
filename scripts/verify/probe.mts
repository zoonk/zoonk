import { type LayoutShift } from "./checks.mts";
import { type MainFrame } from "./content-frames.mts";

/**
 * Every function here runs in the browser and reads nothing outside itself, so Playwright can send
 * it with `addInitScript` or `evaluate`; that is why helpers live inside the function that uses
 * them.
 */
export type ProbeState = {
  /** What's drawn around the main region: the app's bars, tabs and sidebar. */
  aroundFrames: MainFrame[];
  blankFrames: number[];
  clicks: number[];
  fcp: number | null;
  lastMutationAt: number;
  lcp: number | null;
  longTasks: { at: number; duration: number }[];
  mainFrames: MainFrame[];
  pendingFrames: number[];
  shifts: LayoutShift[];
  skeletonFrames: number[];
  urls: { at: number; href: string }[];
};

declare global {
  var zoonkVerify: ProbeState | undefined;
}

export function installProbe() {
  const MAX_FRAMES = 2000;
  const TEXT_LENGTH = 30;
  /** Counting a region's words lays it out, so they're read at most this often. */
  const WORDS_EVERY_MS = 100;

  const state: ProbeState = {
    aroundFrames: [],
    blankFrames: [],
    clicks: [],
    fcp: null,
    lastMutationAt: 0,
    lcp: null,
    longTasks: [],
    mainFrames: [],
    pendingFrames: [],
    shifts: [],
    skeletonFrames: [],
    urls: [{ at: 0, href: location.href }],
  };

  globalThis.zoonkVerify = state;

  function describe(node: Node | null | undefined): string {
    if (!(node instanceof HTMLElement || node instanceof SVGElement)) {
      return "#text";
    }

    const id = node.id ? `#${node.id}` : "";
    const slot = node.dataset.slot ? `[data-slot=${node.dataset.slot}]` : "";
    const className = node.classList[0] ? `.${node.classList[0]}` : "";
    const text = node.textContent?.trim().slice(0, TEXT_LENGTH);
    return `${node.tagName.toLowerCase()}${id}${slot}${className}${text ? ` "${text}"` : ""}`;
  }

  /** The DOM library doesn't type layout shifts yet. */
  type ShiftEntry = PerformanceEntry & {
    hadRecentInput: boolean;
    sources?: { currentRect: DOMRectReadOnly; node?: Node | null; previousRect: DOMRectReadOnly }[];
    value: number;
  };

  new PerformanceObserver((list) => {
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- A layout-shift observer only lists layout shifts.
    for (const entry of list.getEntries() as ShiftEntry[]) {
      if (!entry.hadRecentInput) {
        state.shifts.push({
          at: entry.startTime,
          sources: (entry.sources ?? []).map((source) => ({
            down: Math.round(source.currentRect.y - source.previousRect.y),
            node: describe(source.node),
            right: Math.round(source.currentRect.x - source.previousRect.x),
          })),
          value: entry.value,
        });
      }
    }
  }).observe({ buffered: true, type: "layout-shift" });

  new PerformanceObserver((list) => {
    state.lcp = list.getEntries().at(-1)?.startTime ?? state.lcp;
  }).observe({ buffered: true, type: "largest-contentful-paint" });

  new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) {
      state.longTasks.push({ at: entry.startTime, duration: entry.duration });
    }
  }).observe({ buffered: true, type: "longtask" });

  new PerformanceObserver((list) => {
    state.fcp = list.getEntriesByName("first-contentful-paint")[0]?.startTime ?? state.fcp;
  }).observe({ buffered: true, type: "paint" });

  new MutationObserver(() => {
    state.lastMutationAt = performance.now();
  }).observe(document, { characterData: true, childList: true, subtree: true });

  document.addEventListener("click", () => state.clicks.push(performance.now()), true);

  // oxlint-disable-next-line unicorn/consistent-function-scoping -- The probe is sent as one function.
  function visible(element: Element) {
    const box = element.getBoundingClientRect();

    return (
      element.checkVisibility({ opacityProperty: true, visibilityProperty: true }) &&
      box.width > 1 &&
      box.height > 1 &&
      box.bottom > 0 &&
      box.right > 0 &&
      box.top < innerHeight &&
      box.left < innerWidth
    );
  }

  function readFrame(now: number) {
    const skeletons = [...document.querySelectorAll('[data-slot="skeleton"]')].filter(
      (element) => element.checkVisibility() && element.getClientRects().length > 0,
    );

    if (state.skeletonFrames.length < MAX_FRAMES && skeletons.length > 0) {
      state.skeletonFrames.push(now);
    }

    // Initial blank time is measured by FCP. After that, a painted empty viewport is a bug.
    if (state.fcp !== null && state.blankFrames.length < MAX_FRAMES) {
      const graphic = [
        ...document.querySelectorAll('img, svg, canvas, [data-slot="skeleton"]'),
      ].some((element) => visible(element));

      const text = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      let meaningful = graphic;

      while (!meaningful && text.nextNode()) {
        const parent = text.currentNode.parentElement;

        meaningful = Boolean(
          text.currentNode.textContent?.trim() &&
          parent &&
          !parent.closest("script, style, template") &&
          visible(parent),
        );
      }

      if (!meaningful) {
        state.blankFrames.push(now);
      }
    }

    if (state.urls.at(-1)?.href !== location.href) {
      state.urls.push({ at: now, href: location.href });
    }

    readRegions(now, skeletons);

    if (
      state.pendingFrames.length < MAX_FRAMES &&
      document.querySelector('[data-link-pending], a[aria-busy="true"]')
    ) {
      state.pendingFrames.push(now);
    }
  }

  let wordsReadAt = -Infinity;
  let words = { around: 0, main: 0 };

  function readRegions(now: number, skeletons: Element[]) {
    const main = document.querySelector("main") ?? document.body;

    if (!main) {
      return;
    }

    if (now - wordsReadAt >= WORDS_EVERY_MS) {
      const [all = 0, inMain = 0] = [document.body, main].map(
        // oxlint-disable-next-line unicorn/prefer-dom-node-text-content -- Only `innerText` skips the router's hidden pages (`display: none`), which `textContent` would count.
        (element) => element.innerText.split(/\s+/u).filter(Boolean).length,
      );

      words = { around: all - inMain, main: inMain };
      wordsReadAt = now;
    }

    for (const region of ["around", "main"] as const) {
      const isMain = region === "main";
      const frames = isMain ? state.mainFrames : state.aroundFrames;
      const last = frames.at(-1);
      const skeleton = skeletons.some((element) => main.contains(element) === isMain);

      if (
        frames.length < MAX_FRAMES &&
        (!last || last.skeleton !== skeleton || last.words !== words[region])
      ) {
        frames.push({ at: now, skeleton, words: words[region] });
      }
    }
  }

  /**
   * The page's own animation-frame callbacks run after this one (React reveals streamed content in
   * one), so a skeleton they replace in the same frame was never on screen.
   */
  function watchFrame() {
    const now = performance.now();
    setTimeout(() => readFrame(now), 0);
    requestAnimationFrame(watchFrame);
  }

  requestAnimationFrame(watchFrame);
}

export function readProbe(): (ProbeState & { now: number; timeOrigin: number }) | null {
  const state = globalThis.zoonkVerify;
  return state ? { ...state, now: performance.now(), timeOrigin: performance.timeOrigin } : null;
}

export function transferredBytes() {
  const [navigation] = performance.getEntriesByType("navigation");
  const html = navigation instanceof PerformanceNavigationTiming ? navigation.transferSize : 0;

  const resources = performance
    .getEntriesByType("resource")
    .filter((entry) => entry instanceof PerformanceResourceTiming);

  // oxlint-disable-next-line unicorn/consistent-function-scoping -- The probe is sent as one function.
  const sum = (entries: PerformanceResourceTiming[]) =>
    entries.reduce((total, entry) => total + entry.transferSize, 0);

  return {
    html,
    scripts: sum(resources.filter((entry) => entry.initiatorType === "script")),
    total: html + sum(resources),
  };
}

/** Whether this is `next dev`: its dev tools mount a `nextjs-portal`, a production build doesn't. */
export function isNextDev(): boolean {
  return document.querySelector("nextjs-portal") !== null;
}

export function findOverflow() {
  const MAX_OFFENDERS = 5;
  const TEXT_LENGTH = 30;
  const viewportWidth = document.documentElement.clientWidth;
  const { scrollWidth } = document.documentElement;

  if (scrollWidth <= viewportWidth) {
    return { offenders: [], scrollWidth, viewportWidth };
  }

  // oxlint-disable-next-line unicorn/consistent-function-scoping -- The probe is sent as one function.
  function clipped(element: Element): boolean {
    for (let parent = element.parentElement; parent && parent !== document.body;) {
      if (getComputedStyle(parent).overflowX !== "visible") {
        return true;
      }

      parent = parent.parentElement;
    }

    return false;
  }

  const sticking = [...document.body.querySelectorAll<HTMLElement>("*")].filter((element) => {
    const rect = element.getBoundingClientRect();
    return rect.width > 0 && rect.right > viewportWidth + 1 && !clipped(element);
  });

  const outermost = sticking.filter(
    (element) => !sticking.some((other) => other !== element && other.contains(element)),
  );

  return {
    offenders: outermost.slice(0, MAX_OFFENDERS).map((element) => {
      const slot = element.dataset.slot ? `[data-slot=${element.dataset.slot}]` : "";
      const text = element.textContent?.trim().slice(0, TEXT_LENGTH);
      const right = Math.round(element.getBoundingClientRect().right);
      return `${element.tagName.toLowerCase()}${slot}${text ? ` "${text}"` : ""} (right edge ${right} px)`;
    }),
    scrollWidth,
    viewportWidth,
  };
}

export function findTruncated(): string[] {
  const MAX_CUT = 10;
  const TEXT_LENGTH = 40;

  const cut = [...document.body.querySelectorAll<HTMLElement>("*")].filter((element) => {
    const ownText = [...element.childNodes].some(
      (node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim(),
    );

    const style = getComputedStyle(element);
    const box = element.getBoundingClientRect();

    // Text only screen readers get (`sr-only`) is clipped to nothing on purpose.
    const visuallyHidden = box.width <= 1 || box.height <= 1 || style.clipPath === "inset(50%)";

    if (!ownText || visuallyHidden || !element.checkVisibility()) {
      return false;
    }

    const clipsWidth = style.overflowX !== "visible" || style.textOverflow === "ellipsis";
    const clipsHeight = style.overflowY !== "visible" || style.webkitLineClamp !== "none";

    return (
      (clipsWidth && element.scrollWidth > element.clientWidth + 1) ||
      (clipsHeight && element.scrollHeight > element.clientHeight + 1)
    );
  });

  return [...new Set(cut.map((element) => element.textContent?.trim().slice(0, TEXT_LENGTH) ?? ""))]
    .filter(Boolean)
    .slice(0, MAX_CUT);
}

export function visibleLinks(): string[] {
  const links = [...document.querySelectorAll<HTMLAnchorElement>("a[href]")].filter((link) => {
    const rect = link.getBoundingClientRect();

    return (
      link.origin === location.origin &&
      link.pathname + link.search !== location.pathname + location.search &&
      link.checkVisibility() &&
      rect.bottom > 0 &&
      rect.top < innerHeight &&
      rect.right > 0 &&
      rect.left < innerWidth
    );
  });

  return [...new Set(links.map((link) => link.pathname + link.search))];
}

export function markLinkTo(path: string): boolean {
  const links = [...document.querySelectorAll<HTMLAnchorElement>("a[href]")];

  for (const link of links) {
    delete link.dataset.zoonkVerifyTarget;
  }

  const target = links.find(
    (link) =>
      link.origin === location.origin &&
      link.pathname + link.search === path &&
      link.checkVisibility(),
  );

  if (target) {
    target.dataset.zoonkVerifyTarget = "";
  }

  return Boolean(target);
}
