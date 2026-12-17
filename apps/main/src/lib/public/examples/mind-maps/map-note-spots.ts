import { type SupportedLocale } from "@zoonk/utils/locale";
import { type ExampleMindMapId } from "./example-mind-maps";

export const MAP_NOTES = ["numbered", "drawing", "compare", "summary"] as const;

export type MapNote = (typeof MAP_NOTES)[number];

/**
 * Where each note points on every language's two maps, in the maps' own 1024 units: each
 * language has its own drawing, so the same part sits somewhere else on each. A spot is on the
 * edge of its part that faces the nearer side, where its note hangs.
 */
export const MAP_NOTE_SPOTS: Record<
  SupportedLocale,
  Record<ExampleMindMapId, Record<MapNote, { x: number; y: number }>>
> = {
  de: {
    atom: {
      compare: { x: 949, y: 845 },
      drawing: { x: 70, y: 198 },
      numbered: { x: 966, y: 74 },
      summary: { x: 23, y: 951 },
    },
    percent: {
      compare: { x: 975, y: 818 },
      drawing: { x: 994, y: 552 },
      numbered: { x: 965, y: 119 },
      summary: { x: 49, y: 929 },
    },
  },
  en: {
    atom: {
      compare: { x: 863, y: 835 },
      drawing: { x: 133, y: 318 },
      numbered: { x: 1005, y: 88 },
      summary: { x: 17, y: 945 },
    },
    percent: {
      compare: { x: 946, y: 829 },
      drawing: { x: 107, y: 564 },
      numbered: { x: 983, y: 59 },
      summary: { x: 35, y: 946 },
    },
  },
  es: {
    atom: {
      compare: { x: 921, y: 831 },
      drawing: { x: 156, y: 528 },
      numbered: { x: 964, y: 62 },
      summary: { x: 23, y: 947 },
    },
    percent: {
      compare: { x: 946, y: 823 },
      drawing: { x: 988, y: 498 },
      numbered: { x: 960, y: 85 },
      summary: { x: 45, y: 940 },
    },
  },
  fr: {
    atom: {
      compare: { x: 949, y: 851 },
      drawing: { x: 151, y: 192 },
      numbered: { x: 1005, y: 68 },
      summary: { x: 69, y: 957 },
    },
    percent: {
      compare: { x: 941, y: 823 },
      drawing: { x: 279, y: 216 },
      numbered: { x: 1004, y: 89 },
      summary: { x: 32, y: 943 },
    },
  },
  it: {
    atom: {
      compare: { x: 940, y: 837 },
      drawing: { x: 172, y: 204 },
      numbered: { x: 992, y: 65 },
      summary: { x: 33, y: 942 },
    },
    percent: {
      compare: { x: 968, y: 836 },
      drawing: { x: 144, y: 660 },
      numbered: { x: 1002, y: 65 },
      summary: { x: 21, y: 950 },
    },
  },
  ja: {
    atom: {
      compare: { x: 885, y: 831 },
      drawing: { x: 132, y: 306 },
      numbered: { x: 949, y: 65 },
      summary: { x: 19, y: 948 },
    },
    percent: {
      compare: { x: 944, y: 831 },
      drawing: { x: 127, y: 618 },
      numbered: { x: 942, y: 76 },
      summary: { x: 69, y: 951 },
    },
  },
  ko: {
    atom: {
      compare: { x: 979, y: 828 },
      drawing: { x: 270, y: 210 },
      numbered: { x: 933, y: 107 },
      summary: { x: 42, y: 938 },
    },
    percent: {
      compare: { x: 851, y: 815 },
      drawing: { x: 134, y: 624 },
      numbered: { x: 938, y: 89 },
      summary: { x: 26, y: 935 },
    },
  },
  pl: {
    atom: {
      compare: { x: 914, y: 829 },
      drawing: { x: 131, y: 318 },
      numbered: { x: 997, y: 69 },
      summary: { x: 21, y: 941 },
    },
    percent: {
      compare: { x: 934, y: 814 },
      drawing: { x: 966, y: 564 },
      numbered: { x: 962, y: 122 },
      summary: { x: 24, y: 934 },
    },
  },
  pt: {
    atom: {
      compare: { x: 947, y: 832 },
      drawing: { x: 137, y: 318 },
      numbered: { x: 993, y: 62 },
      summary: { x: 42, y: 944 },
    },
    percent: {
      compare: { x: 855, y: 822 },
      drawing: { x: 990, y: 606 },
      numbered: { x: 982, y: 85 },
      summary: { x: 30, y: 939 },
    },
  },
  tr: {
    atom: {
      compare: { x: 927, y: 846 },
      drawing: { x: 180, y: 540 },
      numbered: { x: 1001, y: 86 },
      summary: { x: 23, y: 956 },
    },
    percent: {
      compare: { x: 947, y: 810 },
      drawing: { x: 158, y: 264 },
      numbered: { x: 918, y: 105 },
      summary: { x: 59, y: 933 },
    },
  },
};
