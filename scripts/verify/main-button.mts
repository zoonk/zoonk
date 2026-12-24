import { type Finding } from "./checks.mts";

/** Where the main button's row sat, noted each time that changed since the first paint. */
export type BarTop = { at: number; top: number };

declare global {
  var zoonkBarTops: BarTop[] | undefined;
}

/** Less is rounding: nobody sees a button move by a pixel. */
const SEEN_MOVE_PX = 2;

/**
 * Follows the main button's row on every painted frame, in the page (`probe.mts`): it's sticky, and
 * the browser leaves a sticky element's move out of its layout shifts.
 */
export function watchMainButton() {
  const tops: BarTop[] = [];
  globalThis.zoonkBarTops = tops;

  function read(at: number) {
    const row = [...document.querySelectorAll('[data-slot="bottom-bar-row"]:not(:empty)')].find(
      (element) => element.checkVisibility({ visibilityProperty: true }),
    );

    const top = row && Math.round(row.getBoundingClientRect().top);
    const painted = performance.getEntriesByName("first-contentful-paint").length > 0;

    if (painted && top !== undefined && top < innerHeight && tops.at(-1)?.top !== top) {
      tops.push({ at, top });
    }
  }

  // Read once the frame's own callbacks have run, so it's where the frame drew it.
  function watchFrame() {
    const at = performance.now();
    setTimeout(() => read(at), 0);
    requestAnimationFrame(watchFrame);
  }

  requestAnimationFrame(watchFrame);
}

/** The main button is what a thumb is already heading for, so any move a person sees fails. */
export function mainButtonFindings(tops: BarTop[]): Finding[] {
  const moves = tops
    .slice(1)
    .map(({ at, top }, index) => ({
      after: Math.round(at - (tops[0]?.at ?? at)),
      down: top - (tops[index]?.top ?? top),
    }));

  const seen = moves.filter(({ down }) => Math.abs(down) >= SEEN_MOVE_PX);

  if (seen.length === 0) {
    return [];
  }

  const listed = seen.map(
    ({ after, down }) =>
      `${Math.abs(down)} px ${down > 0 ? "down" : "up"}, ${after} ms after it showed`,
  );

  return [
    {
      check: "main button moved",
      level: "fail",
      message: `as the page loaded: ${listed.join("; ")}`,
      unit: "px",
      value: Math.max(...seen.map(({ down }) => Math.abs(down))),
    },
  ];
}
