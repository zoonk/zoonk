import { type Finding } from "./checks.mts";

/**
 * Where the main button's row ended, noted each time that changed since the first paint. The button
 * is the row's last line, so a quiet action arriving on a line over it moves nothing under a thumb.
 */
export type BarEnd = { at: number; end: number };

declare global {
  var zoonkBarEnds: BarEnd[] | undefined;
}

/** Less is rounding: nobody sees a button move by a pixel. */
const SEEN_MOVE_PX = 2;

/**
 * Follows the main button's row on every painted frame, in the page (`probe.mts`): it's sticky, and
 * the browser leaves a sticky element's move out of its layout shifts.
 */
export function watchMainButton() {
  const ends: BarEnd[] = [];
  globalThis.zoonkBarEnds = ends;

  function read(at: number) {
    const row = [...document.querySelectorAll('[data-slot="bottom-bar-row"]:not(:empty)')].find(
      (element) => element.checkVisibility({ visibilityProperty: true }),
    );

    const box = row?.getBoundingClientRect();
    const painted = performance.getEntriesByName("first-contentful-paint").length > 0;

    if (!painted || !box || box.top >= innerHeight) {
      return;
    }

    const end = Math.round(box.bottom);

    if (ends.at(-1)?.end !== end) {
      ends.push({ at, end });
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
export function mainButtonFindings(ends: BarEnd[]): Finding[] {
  const moves = ends
    .slice(1)
    .map(({ at, end }, index) => ({
      after: Math.round(at - (ends[0]?.at ?? at)),
      down: end - (ends[index]?.end ?? end),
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
