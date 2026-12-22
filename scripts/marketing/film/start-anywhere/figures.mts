/* oxlint-disable no-magic-numbers -- Drawings, point by point. */
/** Constellations that turn out to be things people learn, drawn in a box from -1 to 1. */

type Point = readonly [number, number];

/** Lines of points. Each point is a star. */
export type Figure = readonly (readonly Point[])[];

const turn = (count: number, draw: (part: number) => Point) =>
  Array.from({ length: count + 1 }, (_, index) => draw(index / count));

const ring = (x: number, y: number, wide: number, high: number, tilt = 0, count = 12) =>
  turn(count, (part) => {
    const [across, down] = [
      wide * Math.cos(part * Math.PI * 2),
      high * Math.sin(part * Math.PI * 2),
    ];

    return [
      x + across * Math.cos(tilt) - down * Math.sin(tilt),
      y + across * Math.sin(tilt) + down * Math.cos(tilt),
    ];
  });

const strand = (side: number) =>
  turn(12, (part) => [side * 0.34 * Math.cos(part * Math.PI * 2.6), part * 2 - 1]);

const [left, right] = [strand(1), strand(-1)];

export const FIGURES = {
  atom: [
    ring(0, 0, 1, 0.34, 0, 14),
    ring(0, 0, 1, 0.34, Math.PI / 3, 14),
    ring(0, 0, 1, 0.34, -Math.PI / 3, 14),
    ring(0, 0, 0.09, 0.09, 0, 5),
  ],
  bubble: [
    [
      [-0.9, -0.55],
      [-0.45, -0.72],
      [0.45, -0.72],
      [0.9, -0.55],
      [0.98, -0.05],
      [0.8, 0.4],
      [0.1, 0.5],
      [-0.4, 0.92],
      [-0.36, 0.48],
      [-0.8, 0.36],
      [-0.98, -0.05],
      [-0.9, -0.55],
    ],
    [
      [-0.5, -0.28],
      [0.52, -0.28],
    ],
    [
      [-0.5, 0.06],
      [0.2, 0.06],
    ],
  ],
  flask: [
    [
      [-0.3, -0.95],
      [0.3, -0.95],
    ],
    [
      [-0.2, -0.95],
      [-0.2, -0.25],
      [-0.78, 0.75],
      [-0.6, 0.95],
      [0.6, 0.95],
      [0.78, 0.75],
      [0.2, -0.25],
      [0.2, -0.95],
    ],
    [
      [-0.5, 0.3],
      [-0.15, 0.2],
      [0.18, 0.36],
      [0.5, 0.3],
    ],
  ],
  globe: [
    ring(0, -0.08, 0.8, 0.8, 0, 16),
    ring(0, -0.08, 0.34, 0.8, 0, 12),
    [
      [-0.8, -0.08],
      [0.8, -0.08],
    ],
    [
      [-0.67, -0.5],
      [0.67, -0.5],
    ],
    [
      [-0.67, 0.34],
      [0.67, 0.34],
    ],
    [
      [-0.42, 0.95],
      [0.42, 0.95],
    ],
    [
      [0, 0.72],
      [0, 0.95],
    ],
  ],
  helix: [
    left,
    right,
    ...[0, 2, 4, 7, 9, 12].map((index) => [left[index] ?? [0, 0], right[index] ?? [0, 0]] as const),
  ],
  note: [
    ring(-0.62, 0.62, 0.26, 0.19, -0.35, 9),
    ring(0.42, 0.42, 0.26, 0.19, -0.35, 9),
    [
      [-0.37, 0.56],
      [-0.37, -0.62],
      [0.67, -0.82],
      [0.67, 0.36],
    ],
    [
      [-0.37, -0.36],
      [0.67, -0.56],
    ],
  ],
  saturn: [
    ring(0, 0, 0.5, 0.5, 0, 12),
    ring(0, 0, 1, 0.24, -0.36, 18),
    ring(0, 0, 0.78, 0.15, -0.36, 14),
  ],
  scales: [
    [
      [0, -0.95],
      [0, 0.84],
    ],
    [
      [-0.42, 0.92],
      [0, 0.84],
      [0.42, 0.92],
      [-0.42, 0.92],
    ],
    [
      [-0.72, -0.6],
      [0, -0.74],
      [0.72, -0.6],
    ],
    [
      [-0.72, -0.6],
      [-1, 0.12],
      [-0.86, 0.3],
      [-0.58, 0.3],
      [-0.44, 0.12],
      [-0.72, -0.6],
    ],
    [
      [-1, 0.12],
      [-0.44, 0.12],
    ],
    [
      [0.72, -0.6],
      [0.44, 0.12],
      [0.58, 0.3],
      [0.86, 0.3],
      [1, 0.12],
      [0.72, -0.6],
    ],
    [
      [0.44, 0.12],
      [1, 0.12],
    ],
  ],
  temple: [
    [
      [-0.95, -0.42],
      [0, -0.95],
      [0.95, -0.42],
      [-0.95, -0.42],
    ],
    ...[-0.72, -0.24, 0.24, 0.72].map(
      (x) =>
        [
          [x, -0.42],
          [x, 0.68],
        ] as const,
    ),
    [
      [-0.95, 0.68],
      [0.95, 0.68],
    ],
    [
      [-1, 0.9],
      [1, 0.9],
    ],
  ],
} as const satisfies Record<string, Figure>;

export type FigureName = keyof typeof FIGURES;
