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
      drawing: { x: 68, y: 198 },
      numbered: { x: 966, y: 74 },
      summary: { x: 23, y: 951 },
    },
    percent: {
      compare: { x: 975, y: 818 },
      drawing: { x: 998, y: 552 },
      numbered: { x: 965, y: 119 },
      summary: { x: 49, y: 929 },
    },
  },
  en: {
    atom: {
      compare: { x: 863, y: 835 },
      drawing: { x: 129, y: 318 },
      numbered: { x: 1005, y: 88 },
      summary: { x: 17, y: 945 },
    },
    percent: {
      compare: { x: 869, y: 792 },
      drawing: { x: 998, y: 522 },
      numbered: { x: 965, y: 95 },
      summary: { x: 20, y: 916 },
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
      drawing: { x: 991, y: 498 },
      numbered: { x: 960, y: 85 },
      summary: { x: 45, y: 940 },
    },
  },
  fr: {
    atom: {
      compare: { x: 949, y: 851 },
      drawing: { x: 128, y: 192 },
      numbered: { x: 1005, y: 68 },
      summary: { x: 39, y: 957 },
    },
    percent: {
      compare: { x: 937, y: 808 },
      drawing: { x: 997, y: 540 },
      numbered: { x: 992, y: 101 },
      summary: { x: 56, y: 931 },
    },
  },
  it: {
    atom: {
      compare: { x: 940, y: 823 },
      drawing: { x: 17, y: 264 },
      numbered: { x: 1006, y: 99 },
      summary: { x: 14, y: 937 },
    },
    percent: {
      compare: { x: 886, y: 821 },
      drawing: { x: 998, y: 522 },
      numbered: { x: 1003, y: 118 },
      summary: { x: 27, y: 942 },
    },
  },
  ja: {
    atom: {
      compare: { x: 885, y: 831 },
      drawing: { x: 94, y: 306 },
      numbered: { x: 949, y: 65 },
      summary: { x: 19, y: 948 },
    },
    percent: {
      compare: { x: 944, y: 831 },
      drawing: { x: 123, y: 618 },
      numbered: { x: 942, y: 76 },
      summary: { x: 69, y: 951 },
    },
  },
  ko: {
    atom: {
      compare: { x: 923, y: 823 },
      drawing: { x: 270, y: 312 },
      numbered: { x: 952, y: 110 },
      summary: { x: 28, y: 937 },
    },
    percent: {
      compare: { x: 851, y: 815 },
      drawing: { x: 112, y: 624 },
      numbered: { x: 938, y: 89 },
      summary: { x: 26, y: 935 },
    },
  },
  pl: {
    atom: {
      compare: { x: 879, y: 807 },
      drawing: { x: 966, y: 504 },
      numbered: { x: 973, y: 95 },
      summary: { x: 23, y: 930 },
    },
    percent: {
      compare: { x: 973, y: 825 },
      drawing: { x: 119, y: 522 },
      numbered: { x: 939, y: 107 },
      summary: { x: 22, y: 941 },
    },
  },
  pt: {
    atom: {
      compare: { x: 927, y: 823 },
      drawing: { x: 130, y: 186 },
      numbered: { x: 999, y: 56 },
      summary: { x: 26, y: 935 },
    },
    percent: {
      compare: { x: 855, y: 822 },
      drawing: { x: 995, y: 606 },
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
      drawing: { x: 154, y: 264 },
      numbered: { x: 918, y: 105 },
      summary: { x: 59, y: 933 },
    },
  },
};
