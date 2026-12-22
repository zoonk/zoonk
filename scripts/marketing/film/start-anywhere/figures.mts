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
  guitar: [
    [
      [-0.16, 0.02],
      [-0.42, 0.1],
      [-0.4, 0.36],
      [-0.56, 0.62],
      [-0.42, 0.92],
      [0, 1],
      [0.42, 0.92],
      [0.56, 0.62],
      [0.4, 0.36],
      [0.42, 0.1],
      [0.16, 0.02],
      [-0.16, 0.02],
    ],
    [
      [-0.07, 0.02],
      [-0.07, -0.72],
      [-0.15, -0.98],
      [0.15, -0.98],
      [0.07, -0.72],
      [0.07, 0.02],
    ],
    ring(0, 0.42, 0.15, 0.13, 0, 8),
    [
      [-0.2, 0.76],
      [0.2, 0.76],
    ],
  ],
  helix: [
    left,
    right,
    ...[0, 2, 4, 7, 9, 12].map((index) => [left[index] ?? [0, 0], right[index] ?? [0, 0]] as const),
  ],
  knight: [
    [
      [-0.55, 0.95],
      [0.6, 0.95],
      [0.55, 0.7],
      [0.5, 0.1],
      [0.36, -0.42],
      [0.06, -0.74],
      [-0.04, -0.98],
      [-0.2, -0.7],
      [-0.5, -0.4],
      [-0.78, 0],
      [-0.66, 0.2],
      [-0.42, 0.12],
      [-0.1, 0.02],
      [-0.4, 0.5],
      [-0.5, 0.7],
      [-0.55, 0.95],
    ],
    [
      [-0.26, -0.34],
      [-0.2, -0.36],
    ],
  ],
  saturn: [
    ring(0, 0, 0.5, 0.5, 0, 12),
    ring(0, 0, 1, 0.24, -0.36, 18),
    ring(0, 0, 0.78, 0.15, -0.36, 14),
  ],
  ship: [
    [
      [-0.9, 0.45],
      [-0.6, 0.9],
      [0.6, 0.9],
      [0.95, 0.4],
      [-0.9, 0.45],
    ],
    [
      [0, 0.42],
      [0, -0.98],
      [0.72, 0.2],
      [0, 0.28],
    ],
    [
      [-0.06, -0.7],
      [-0.66, 0.24],
      [-0.06, 0.28],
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
