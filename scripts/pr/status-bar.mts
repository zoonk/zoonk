import { type Box } from "./pixels.mts";

/** A phone in portrait is at least this many times taller than wide; tablets and open foldables aren't. */
const TALL = 1.9;

/**
 * How far down the system's items reach, as a part of the screen's short side, so it holds at any
 * density: 54 pt on a 402 pt iPhone, past its Dynamic Island, and 36 dp on a Pixel Fold.
 */
const TALL_BAR = 0.134;
const WIDE_BAR = 0.045;

/** In points: the iPhone Duo's screens, closed and open, whose status bar is a column at the right edge. */
const SIDE_BAR_SCREENS = [
  { height: 678, width: 466 },
  { height: 669, width: 951 },
];

const SIDE_BAR = { height: 150, width: 81 };

/** In points: a black dot some simulator captures leave in the screen's top corner. */
const CORNER = 8;

/**
 * Where the system draws over a device screenshot, in its pixels: the clock, the battery and the
 * camera cutout, which differ between two shots of the same screen. Even agent-device's
 * --normalize-status-bar leaves the charging mark and the Dynamic Island changing on iOS.
 */
export function statusBarAreas({ height, width }: { height: number; width: number }): Box[] {
  const side = SIDE_BAR_SCREENS.find(
    (screen) => width * screen.height === height * screen.width && width % screen.width === 0,
  );

  if (side) {
    const scale = width / side.width;
    const bar = { height: SIDE_BAR.height * scale, width: SIDE_BAR.width * scale };

    return [
      { ...bar, x: width - bar.width, y: 0 },
      { height: CORNER * scale, width: CORNER * scale, x: 0, y: 0 },
    ];
  }

  const part = height / width >= TALL ? TALL_BAR : WIDE_BAR;
  return [{ height: Math.round(Math.min(height, width) * part), width, x: 0, y: 0 }];
}
