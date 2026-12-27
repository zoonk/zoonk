/**
 * Any SVG shape's outline as absolute `M`, `L`, `C` and `Z` steps, every point already where it ends
 * up on the panel, so an app needs to know nothing else about paths. Runs in the page.
 */
export type Point = [x: number, y: number];
export type ToPanel = (x: number, y: number) => Point;

/** How far a curve's handles reach to draw a quarter of a circle. */
const QUARTER = 0.5523;

function step(letter: "C" | "L" | "M", ...points: readonly Point[]): string {
  return `${letter}${points.map(([x, y]) => `${x} ${y}`).join(" ")}`;
}

function polygon(points: readonly Point[], isClosed: boolean): string {
  return (
    points.map((point, index) => step(index ? "L" : "M", point)).join("") + (isClosed ? "Z" : "")
  );
}

function roundedRect(element: SVGRectElement, at: ToPanel): string {
  const x = element.x.baseVal.value;
  const y = element.y.baseVal.value;
  const width = element.width.baseVal.value;
  const height = element.height.baseVal.value;
  const r = Math.min(Number.parseFloat(getComputedStyle(element).rx) || 0, width / 2, height / 2);
  const k = r * QUARTER;
  const right = x + width;
  const bottom = y + height;

  if (!r) {
    return polygon([at(x, y), at(right, y), at(right, bottom), at(x, bottom)], true);
  }

  return [
    step("M", at(x + r, y)),
    step("L", at(right - r, y)),
    step("C", at(right - r + k, y), at(right, y + r - k), at(right, y + r)),
    step("L", at(right, bottom - r)),
    step("C", at(right, bottom - r + k), at(right - r + k, bottom), at(right - r, bottom)),
    step("L", at(x + r, bottom)),
    step("C", at(x + r - k, bottom), at(x, bottom - r + k), at(x, bottom - r)),
    step("L", at(x, y + r)),
    step("C", at(x, y + r - k), at(x + r - k, y), at(x + r, y)),
    "Z",
  ].join("");
}

function ellipse(element: SVGEllipseElement, at: ToPanel): string {
  const cx = element.cx.baseVal.value;
  const cy = element.cy.baseVal.value;
  const rx = element.rx.baseVal.value;
  const ry = element.ry.baseVal.value;
  const [a, b] = [rx * QUARTER, ry * QUARTER];

  return [
    step("M", at(cx + rx, cy)),
    step("C", at(cx + rx, cy + b), at(cx + a, cy + ry), at(cx, cy + ry)),
    step("C", at(cx - a, cy + ry), at(cx - rx, cy + b), at(cx - rx, cy)),
    step("C", at(cx - rx, cy - b), at(cx - a, cy - ry), at(cx, cy - ry)),
    step("C", at(cx + a, cy - ry), at(cx + rx, cy - b), at(cx + rx, cy)),
    "Z",
  ].join("");
}

type Curve = [Point, Point, Point];

type Arc = {
  from: Point;
  isLarge: boolean;
  isSweep: boolean;
  radii: Point;
  tilt: number;
  to: Point;
};

/** An arc as curves of a quarter turn or less. */
function arcCurves({ from, isLarge, isSweep, radii, tilt, to }: Arc): Curve[] {
  const [x1, y1] = from;
  const [x2, y2] = to;

  if (!radii[0] || !radii[1] || (x1 === x2 && y1 === y2)) {
    return [[from, to, to]];
  }

  const [cos, sin] = [Math.cos(tilt), Math.sin(tilt)];
  const [dx, dy] = [(x1 - x2) / 2, (y1 - y2) / 2];
  const [a, b] = [cos * dx + sin * dy, -sin * dx + cos * dy];
  const grow = Math.max(1, Math.hypot(a / radii[0], b / radii[1]));
  const [rx, ry] = [radii[0] * grow, radii[1] * grow];
  const reach = rx * rx * b * b + ry * ry * a * a;

  const k =
    (isLarge === isSweep ? -1 : 1) * Math.sqrt(Math.max(0, (rx * rx * ry * ry - reach) / reach));

  const [cx1, cy1] = [(k * rx * b) / ry, (-k * ry * a) / rx];

  const [cx, cy] = [cos * cx1 - sin * cy1 + (x1 + x2) / 2, sin * cx1 + cos * cy1 + (y1 + y2) / 2];

  const start = Math.atan2((b - cy1) / ry, (a - cx1) / rx);
  const turned = Math.atan2((-b - cy1) / ry, (-a - cx1) / rx) - start;
  const full = 2 * Math.PI;
  const by =
    isSweep && turned < 0 ? turned + full : !isSweep && turned > 0 ? turned - full : turned;
  const parts = Math.max(1, Math.ceil(Math.abs(by) / (Math.PI / 2) - 1e-6));
  const each = by / parts;
  const handle = (4 / 3) * Math.tan(each / 4);

  const on = (u: number, v: number): Point => [
    cx + rx * cos * u - ry * sin * v,
    cy + rx * sin * u + ry * cos * v,
  ];

  return Array.from({ length: parts }, (_, index): Curve => {
    const [p, q] = [start + index * each, start + (index + 1) * each];

    return [
      on(Math.cos(p) - handle * Math.sin(p), Math.sin(p) + handle * Math.cos(p)),
      on(Math.cos(q) + handle * Math.sin(q), Math.sin(q) - handle * Math.cos(q)),
      on(Math.cos(q), Math.sin(q)),
    ];
  });
}

/** Reads a path's own letters and numbers, one at a time. */
function pathReader(d: string) {
  const all = d.match(/[a-zA-Z]|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/gu) ?? [];
  let index = 0;

  const number = () => {
    const value = Number(all[index]);
    index += 1;
    return value;
  };

  return {
    /** An arc's two flags can be glued to the number after them. */
    flag: () => {
      const one = all[index] ?? "0";

      if (one.length > 1 && /^[01]/u.test(one)) {
        all[index] = one.slice(1);
        return one.startsWith("1");
      }

      index += 1;
      return Number(one) === 1;
    },
    hasMore: () => index < all.length,
    letter: () => {
      const one = all[index] ?? "";

      if (!/[a-zA-Z]/u.test(one)) {
        return null;
      }

      index += 1;
      return one;
    },
    number,
    point: ([x, y]: Point): Point => [x + number(), y + number()],
  };
}

function freePath(d: string, at: ToPanel): string {
  const reader = pathReader(d);
  const out: string[] = [];
  let here: Point = [0, 0];
  let start: Point = [0, 0];
  let handle: Point = [0, 0];
  let before = "";
  let letter = "";

  const curve = (...[a, b, c]: Curve) => {
    out.push(step("C", at(...a), at(...b), at(...c)));
    handle = b;
    here = c;
  };

  const line = (to: Point) => {
    here = to;
    out.push(step("L", at(...to)));
  };

  const mirrored = (after: RegExp): Point =>
    after.test(before) ? [2 * here[0] - handle[0], 2 * here[1] - handle[1]] : here;

  const bend = (by: Point, to: Point) => {
    const towards = (from: Point): Point => [
      from[0] + (2 / 3) * (by[0] - from[0]),
      from[1] + (2 / 3) * (by[1] - from[1]),
    ];

    curve(towards(here), towards(to), to);
    handle = by;
  };

  while (reader.hasMore()) {
    letter = reader.letter() ?? letter;
    const kind = letter.toUpperCase();
    const isBy = letter !== kind;
    const from: Point = isBy ? here : [0, 0];

    switch (kind) {
      case "M":
        here = reader.point(from);
        start = here;
        out.push(step("M", at(...here)));
        letter = isBy ? "l" : "L";
        break;
      case "L":
        line(reader.point(from));
        break;
      case "H":
        line([from[0] + reader.number(), here[1]]);
        break;
      case "V":
        line([here[0], from[1] + reader.number()]);
        break;
      case "C":
        curve(reader.point(from), reader.point(from), reader.point(from));
        break;
      case "S":
        curve(mirrored(/[CS]/u), reader.point(from), reader.point(from));
        break;
      case "Q":
        bend(reader.point(from), reader.point(from));
        break;
      case "T":
        bend(mirrored(/[QT]/u), reader.point(from));
        break;
      case "A": {
        const radii: Point = [Math.abs(reader.number()), Math.abs(reader.number())];
        const tilt = (reader.number() * Math.PI) / 180;
        const isLarge = reader.flag();
        const isSweep = reader.flag();
        const to = reader.point(from);

        for (const each of arcCurves({ from: here, isLarge, isSweep, radii, tilt, to })) {
          curve(...each);
        }

        here = to;
        break;
      }
      case "Z":
        out.push("Z");
        here = start;
        break;
      default:
        reader.number();
    }

    before = kind;
  }

  return out.join("");
}

export function outlineOf(element: SVGGraphicsElement, at: ToPanel): string | null {
  if (element instanceof SVGLineElement) {
    return polygon(
      [
        at(element.x1.baseVal.value, element.y1.baseVal.value),
        at(element.x2.baseVal.value, element.y2.baseVal.value),
      ],
      false,
    );
  }

  if (element instanceof SVGPolylineElement || element instanceof SVGPolygonElement) {
    return polygon(
      [...element.points].map((point) => at(point.x, point.y)),
      element instanceof SVGPolygonElement,
    );
  }

  if (element instanceof SVGRectElement) {
    return roundedRect(element, at);
  }

  if (element instanceof SVGEllipseElement) {
    return ellipse(element, at);
  }

  return element instanceof SVGPathElement ? freePath(element.getAttribute("d") ?? "", at) : null;
}
