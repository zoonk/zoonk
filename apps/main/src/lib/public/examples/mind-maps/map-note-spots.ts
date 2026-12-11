import { type SupportedLocale } from "@zoonk/utils/locale";
import { type ExampleMindMapId } from "./example-mind-maps";

export const MAP_NOTES = ["numbered", "drawing", "compare", "summary"] as const;

export type MapNote = (typeof MAP_NOTES)[number];

/**
 * Where each note points on every language's two maps, in the maps' own 1024 units: each
 * language has its own drawing, so the same part sits somewhere else on each.
 */
export const MAP_NOTE_SPOTS: Record<
  SupportedLocale,
  Record<ExampleMindMapId, Record<MapNote, { x: number; y: number }>>
> = {
  de: {
    atom: {
      compare: { x: 933, y: 790 },
      drawing: { x: 945, y: 300 },
      numbered: { x: 24, y: 68 },
      summary: { x: 38, y: 950 },
    },
    percent: {
      compare: { x: 828, y: 800 },
      drawing: { x: 996, y: 262 },
      numbered: { x: 22, y: 92 },
      summary: { x: 38, y: 950 },
    },
  },
  en: {
    atom: {
      compare: { x: 866, y: 790 },
      drawing: { x: 975, y: 360 },
      numbered: { x: 26, y: 110 },
      summary: { x: 38, y: 953 },
    },
    percent: {
      compare: { x: 988, y: 800 },
      drawing: { x: 918, y: 320 },
      numbered: { x: 28, y: 70 },
      summary: { x: 38, y: 945 },
    },
  },
  es: {
    atom: {
      compare: { x: 795, y: 790 },
      drawing: { x: 988, y: 340 },
      numbered: { x: 24, y: 79 },
      summary: { x: 38, y: 940 },
    },
    percent: {
      compare: { x: 805, y: 800 },
      drawing: { x: 924, y: 336 },
      numbered: { x: 26, y: 91 },
      summary: { x: 50, y: 945 },
    },
  },
  fr: {
    atom: {
      compare: { x: 866, y: 790 },
      drawing: { x: 962, y: 175 },
      numbered: { x: 24, y: 73 },
      summary: { x: 38, y: 955 },
    },
    percent: {
      compare: { x: 933, y: 800 },
      drawing: { x: 912, y: 356 },
      numbered: { x: 28, y: 136 },
      summary: { x: 86, y: 955 },
    },
  },
  it: {
    atom: {
      compare: { x: 930, y: 790 },
      drawing: { x: 958, y: 175 },
      numbered: { x: 26, y: 68 },
      summary: { x: 38, y: 957 },
    },
    percent: {
      compare: { x: 846, y: 800 },
      drawing: { x: 924, y: 320 },
      numbered: { x: 28, y: 70 },
      summary: { x: 38, y: 945 },
    },
  },
  ja: {
    atom: {
      compare: { x: 994, y: 790 },
      drawing: { x: 978, y: 318 },
      numbered: { x: 26, y: 92 },
      summary: { x: 40, y: 950 },
    },
    percent: {
      compare: { x: 961, y: 800 },
      drawing: { x: 950, y: 336 },
      numbered: { x: 26, y: 108 },
      summary: { x: 62, y: 950 },
    },
  },
  ko: {
    atom: {
      compare: { x: 956, y: 790 },
      drawing: { x: 968, y: 305 },
      numbered: { x: 30, y: 87 },
      summary: { x: 46, y: 952 },
    },
    percent: {
      compare: { x: 915, y: 800 },
      drawing: { x: 985, y: 268 },
      numbered: { x: 32, y: 110 },
      summary: { x: 104, y: 955 },
    },
  },
  pl: {
    atom: {
      compare: { x: 998, y: 790 },
      drawing: { x: 970, y: 165 },
      numbered: { x: 24, y: 68 },
      summary: { x: 38, y: 955 },
    },
    percent: {
      compare: { x: 956, y: 790 },
      drawing: { x: 996, y: 268 },
      numbered: { x: 34, y: 108 },
      summary: { x: 38, y: 946 },
    },
  },
  pt: {
    atom: {
      compare: { x: 880, y: 790 },
      drawing: { x: 978, y: 280 },
      numbered: { x: 28, y: 66 },
      summary: { x: 38, y: 952 },
    },
    percent: {
      compare: { x: 880, y: 800 },
      drawing: { x: 926, y: 320 },
      numbered: { x: 28, y: 70 },
      summary: { x: 46, y: 948 },
    },
  },
  tr: {
    atom: {
      compare: { x: 978, y: 790 },
      drawing: { x: 955, y: 315 },
      numbered: { x: 38, y: 94 },
      summary: { x: 44, y: 950 },
    },
    percent: {
      compare: { x: 911, y: 800 },
      drawing: { x: 915, y: 362 },
      numbered: { x: 28, y: 116 },
      summary: { x: 38, y: 955 },
    },
  },
};
