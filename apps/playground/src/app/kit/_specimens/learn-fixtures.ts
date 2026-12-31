import { type RoadStage } from "@zoonk/learn/_components/road";

type IconName =
  | "camera"
  | "candle"
  | "clock"
  | "cloud"
  | "coffee-cup"
  | "eye"
  | "light-bulb"
  | "paint-palette"
  | "picture-frame"
  | "pie-chart"
  | "pizza"
  | "price-tag"
  | "receipt"
  | "sun"
  | "window";

export function picture(name: IconName) {
  return { smallUrl: `/lesson-icons/${name}-96.webp`, url: `/lesson-icons/${name}-256.webp` };
}

const TITLES = [
  "Your first photos",
  "Framing a shot",
  "Holding it steady",
  "Shutter speed",
  "Aperture and depth",
  "What the buttons do",
  "Reading a histogram",
  "Exposure by hand",
  "Reading the light",
  "Focus and sharpness",
  "Color at capture",
  "Portraits in daylight",
  "Backgrounds that help",
  "The hour before sunset",
  "Using a reflector",
  "Rain and fog",
  "One light at home",
  "Moving subjects",
  "Editing color",
  "A series of five",
  "Your first print",
] as const;

const GROUP = 3;

/** What a stage or its closer looks like from where the learner is; a closer comes half a step after its stage. */
function getState(place: number, at: number): RoadStage["state"] {
  if (place < at) {
    return "done";
  }

  return place === at ? "now" : "ahead";
}

/**
 * A plan's stages, closed every third one and at its end. `at` is the learner's stage; on a closer's
 * turn it's half a step past the stage it closes (12.5).
 */
export function getStages({
  at,
  closer = "trickster",
  total,
}: {
  at: number;
  closer?: NonNullable<RoadStage["closer"]>["kind"];
  total: number;
}): RoadStage[] {
  return Array.from({ length: total }, (_, index) => {
    const number = index + 1;
    const isClosed = number % GROUP === 0 || number === total;

    return {
      closer: isClosed
        ? { kind: closer, planItemId: null, state: getState(number + 1 / 2, at) }
        : null,
      id: number,
      number,
      state: getState(number, at),
      title: TITLES[index % TITLES.length] ?? "",
    };
  });
}
