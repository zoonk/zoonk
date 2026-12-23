const USUAL_REM = 16;

/** How much larger than usual the learner's text is, for widths that hold a name. */
export function readTextScale(): number {
  if (typeof document === "undefined") {
    return 1;
  }

  const { fontSize } = getComputedStyle(document.documentElement);
  return Number(fontSize.replace("px", "")) / USUAL_REM;
}
