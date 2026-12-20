/* oxlint-disable no-magic-numbers -- Source pixels, output pixels and durations in seconds. */
import { z } from "zod";
import { STORE_MARKETS } from "../../../../apps/main/src/lib/public/store-frames.ts";
import exams from "./exams.json" with { type: "json" };

export const marketSchema = z.enum([...STORE_MARKETS.apple, ...STORE_MARKETS.play]);
export type Market = z.infer<typeof marketSchema>;
export function question(market: Market) {
  const key = market.split("-")[0];
  const exam = Object.entries(exams).find(([id]) => id === market || id === key)?.[1];

  if (!exam) {
    throw new Error(`No question for ${market}`);
  }

  return exam;
}

export const devices = {
  ipad: { band: 260, height: 1600, left: 80, size: 94, width: 1200 },
  iphone: { band: 332, height: 1920, left: 64, size: 106, width: 886 },
  phone: { band: 344, height: 1920, left: 100, size: 118, width: 1080 },
};
export type Device = keyof typeof devices;

export type Scene =
  | "plan"
  | "balance"
  | "check"
  | "tutor"
  | "lesson"
  | "earth"
  | "chem"
  | "exam"
  | "speaking"
  | "ended"
  | "feedback"
  | "reply";
type Shot = [Scene, number];
export function films(device: Device): Record<string, Shot[]> {
  const ipad = device === "ipad";

  const review: Shot[] = ipad
    ? [
        ["ended", 1.5],
        ["feedback", 6],
      ]
    : [["feedback", 7.5]];

  return device === "phone"
    ? {
        promo: [
          ["lesson", 6],
          ["plan", 3.5],
          ["earth", 5.5],
          ["chem", 7],
          ["exam", 6],
          ["speaking", 3],
          ["feedback", 5.5],
          ["reply", 5],
        ],
      }
    : {
        "01-algebra": [
          ["plan", 4],
          ["balance", 7],
          ["check", 4],
          ["tutor", 5],
        ],
        "02-practice": [
          ["lesson", ipad ? 7.5 : 6],
          ["earth", ipad ? 6.5 : 6],
          ["chem", 8],
          ["exam", 6.5],
        ],
        "03-conversation": [["speaking", 3], ...review, ["reply", 7]],
      };
}

function tablet(scene: Scene, market: Market) {
  // Centered width, top, bottom, start of pinned feedback (if any), output width.
  const crops: Record<Scene, [number, number, number, number, number]> = {
    balance: [1424, 66, 1456, 0, 1152],
    check: [1424, 184, 1424, 2332, 1152],
    chem: [1424, 184, 1592, 2448, 1152],
    earth: [1464, 184, 1938, 0, 1088],
    ended: [1560, 1006, 1746, 0, 1120],
    exam: [1424, 66, "chart" in question(market) ? 1420 : 756, 2448, 1152],
    feedback: [1560, 66, 806, 0, 1120],
    lesson: [1424, 66, 918, 2448, 1152],
    plan: [1344, 114, 1146, 0, 1112],
    reply: [1424, 66, 586, 2448, 1152],
    speaking: [1560, 66, 924, 0, 1120],
    tutor: [1136, 860, 1430, 0, 1112],
  };

  const [span, top, bottom, foot, width] = crops[scene];

  const height = Math.round(((bottom - top + (foot ? 2614 - foot : 0)) * width) / span / 2) * 2;
  const y = Math.round((260 + (1300 - height) * 0.47) / 2) * 2;
  const crop = `crop=${span}:ih:(iw-${span})/2:0`;
  const body = `crop=iw:${bottom - top}:0:${top}`;

  const filter = foot
    ? `${crop},split[up][down];[up]${body}[body];[down]crop=iw:${2614 - foot}:0:${foot}[bar];[body][bar]vstack`
    : `${crop},${body}`;

  return { filter, height, width, x: (1200 - width) / 2, y };
}

export function layout(device: Device, scene: Scene, market: Market) {
  if (device === "ipad") {
    return tablet(scene, market);
  }

  if (device === "phone") {
    return { filter: "crop=1080:2280:0:84", height: 1530, width: 712, x: 184, y: 344 };
  }

  return {
    filter: "crop=iw:ih-182:0:182,pad=iw:ih+22:0:22:white",
    height: 1540,
    width: 758,
    x: 64,
    y: 332,
  };
}
