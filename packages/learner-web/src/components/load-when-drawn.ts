const OPENS_ATTRIBUTE = "data-opens";

/**
 * For code a press needs, called as its page's scripts run. When the server drew what `opens` it, the
 * code is asked for then, ahead of every page the screen prefetches: a tap on a page that just
 * appeared would wait for all of them first. Gives what the opener takes to be found.
 */
export function loadWhenDrawn({ load, opens }: { load: () => void; opens: string }) {
  const isDrawn =
    typeof document !== "undefined" &&
    document.querySelector(`[${OPENS_ATTRIBUTE}="${opens}"]`) !== null;

  if (isDrawn) {
    load();
  }

  return { [OPENS_ATTRIBUTE]: opens, onFocus: load, onPointerDown: load, onPointerEnter: load };
}
