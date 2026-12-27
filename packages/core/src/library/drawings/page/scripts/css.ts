/** Reads the styles the browser worked out, in the units an app draws with. Runs in the page. */
const HALF_TURN = 180;
const HEX = 16;

export function toDegrees(radians: number): number {
  return (radians * HALF_TURN) / Math.PI;
}

export function toRadians(degrees: number): number {
  return (degrees * Math.PI) / HALF_TURN;
}

export function rounded(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * The number a CSS length or angle starts with, and 0 for one that has none, such as `auto`.
 * `Number("16px")` is NaN, so the unit has to go first.
 */
export function cssNumber(value: string): number {
  return Number(/^[-+]?[\d.]+(?:e[-+]?\d+)?/iu.exec(value)?.[0] ?? 0);
}

function createColorReader() {
  const canvas = document.createElement("canvas");
  canvas.width = 1;
  canvas.height = 1;
  const pen = canvas.getContext("2d", { willReadFrequently: true });
  const known = new Map<string, string | undefined>();

  return (css: string, opacity = 1): string | undefined => {
    const key = `${css} ${opacity}`;

    if (!pen || !css || css === "none" || css === "transparent") {
      return undefined;
    }

    if (!known.has(key)) {
      pen.clearRect(0, 0, 1, 1);
      // A color the canvas can't read leaves the one before it.
      pen.fillStyle = "#000";
      pen.fillStyle = css;
      pen.fillRect(0, 0, 1, 1);
      const [red = 0, green = 0, blue = 0, alpha = 0] = pen.getImageData(0, 0, 1, 1).data;
      const seen = Math.round(alpha * opacity);
      const parts = [red, green, blue, seen].map((one) => one.toString(HEX).padStart(2, "0"));
      known.set(key, seen === 0 ? undefined : `#${parts.join("")}`);
    }

    return known.get(key);
  };
}

/** Any CSS color as `#rrggbbaa`, or nothing when it can't be seen. */
export const colorOf = createColorReader();

export function isGray(style: CSSStyleDeclaration): true | undefined {
  return /grayscale\(1/u.test(style.filter) || undefined;
}

const DASHED = { gap: 2, line: 2.4 };
const DOTTED = { gap: 1.4, line: 1 };

/** A border's dashes, as the browser spaces them for its width. */
export function borderDash(style: string, width: number): number[] | undefined {
  const dash = style === "dashed" ? DASHED : style === "dotted" && DOTTED;
  return dash ? [rounded(width * dash.line), rounded(width * dash.gap)] : undefined;
}
