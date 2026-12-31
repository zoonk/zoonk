/** How the talk is going for them, the server's own words (`PRACTICE_MOODS`). */
export type FaceMood = "angry" | "annoyed" | "gone" | "leaving" | "listening" | "warm";

type Expression = {
  /** Each brow from its outer end to its inner one, and the right one the other way around. */
  brows: readonly [string, string];
  /** What the eyes do: how far they look away, how open they are, and how wide when they're shut. */
  look: { away: number; open: number; wide?: number };
  mouth: string;
};

/** Every path has the same points in the same order, so one turns into another. */
export const EXPRESSIONS: Readonly<Record<FaceMood, Expression>> = {
  angry: {
    brows: ["M42.5 43.5Q50 45.5 56.5 50.5", "M77.5 43.5Q70 45.5 63.5 50.5"],
    look: { away: 0, open: 0.9 },
    mouth: "M51 77.5Q60 70 69 77.5",
  },
  annoyed: {
    brows: ["M42.5 45.5Q49 44.5 56 48.5", "M77.5 45.5Q71 44.5 64 48.5"],
    look: { away: 0, open: 0.9 },
    mouth: "M52.5 75.5Q60 74 67.5 75.5",
  },
  gone: {
    brows: ["M43 47.5Q49 46.5 55 47.5", "M77 47.5Q71 46.5 65 47.5"],
    look: { away: 0, open: 0.45, wide: 1.5 },
    mouth: "M53.5 77Q60 73.5 66.5 77",
  },
  leaving: {
    brows: ["M43 47.5Q48.5 45.5 55 46", "M77 45Q71 42.5 65 45"],
    look: { away: 3, open: 1 },
    mouth: "M52.5 76Q60 74.5 67.5 73.5",
  },
  listening: {
    brows: ["M43 46.5Q49 43 55 45.5", "M77 46.5Q71 43 65 45.5"],
    look: { away: 0, open: 1 },
    mouth: "M53 74Q60 77.5 67 74",
  },
  warm: {
    brows: ["M43 45Q49 40.5 55 44", "M77 45Q71 40.5 65 44"],
    look: { away: 0, open: 1 },
    mouth: "M50 72Q60 83 70 72",
  },
};
