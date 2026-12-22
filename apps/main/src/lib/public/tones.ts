import { type CastName } from "./cast";
import { type FeatureSlug, type SolutionSlug } from "./marketing-pages";

/**
 * A color field, each with one job: `blue` for goals, plans and exams, `mint` for talking (the tutor,
 * languages), `violet` for a challenge and for work, `peach` for exploring (maps, courses), `sky` for
 * doing (lessons, review), and `paper` between them.
 */
export type Tone = "blue" | "mint" | "paper" | "peach" | "sky" | "violet";

/** The objects that lie on a poster: cut-outs of our own course art (`/marketing/props`). */
export type PropName =
  | "american-sign-language"
  | "biology"
  | "creative-writing"
  | "data-science"
  | "digital-circuits"
  | "drawing"
  | "economics"
  | "electrical-work"
  | "graphic-design"
  | "history"
  | "laptop-chart"
  | "law"
  | "management"
  | "mathematics"
  | "metallurgy"
  | "music"
  | "photography"
  | "pour-over-coffee"
  | "probability"
  | "psychology"
  | "quantum-physics"
  | "software-engineering";

export type Art = { cast: CastName } | { prop: PropName };
type PosterLook = { art: Art; tone: Exclude<Tone, "paper"> };

/** Each feature's color and picture: its page's hero, its tile in the menus and its share card. */
export const FEATURE_LOOKS: Readonly<Record<FeatureSlug, PosterLook>> = {
  certificates: { art: { cast: "zu-proud" }, tone: "sky" },
  challenges: { art: { cast: "trickster-sly" }, tone: "violet" },
  "conversation-practice": { art: { cast: "zu-wow" }, tone: "mint" },
  "hands-on-practice": { art: { prop: "electrical-work" }, tone: "sky" },
  "mind-maps": { art: { prop: "drawing" }, tone: "peach" },
  "mistake-review": { art: { cast: "zu-think" }, tone: "violet" },
  "mock-exams": { art: { prop: "history" }, tone: "blue" },
  "personal-tutor": { art: { cast: "zu-kind" }, tone: "mint" },
  "short-lessons": { art: { prop: "music" }, tone: "sky" },
  "skip-what-you-know": { art: { prop: "mathematics" }, tone: "sky" },
  "spaced-review": { art: { prop: "psychology" }, tone: "peach" },
  "study-plan": { art: { cast: "zu-happy" }, tone: "blue" },
  "study-reminders": { art: { cast: "zu-sleepy" }, tone: "sky" },
  "writing-feedback": { art: { prop: "creative-writing" }, tone: "peach" },
  "your-own-material": { art: { prop: "biology" }, tone: "violet" },
};

export const SOLUTION_LOOKS: Readonly<Record<SolutionSlug, PosterLook>> = {
  "career-change": { art: { prop: "data-science" }, tone: "violet" },
  "exam-prep": { art: { cast: "zu-think" }, tone: "blue" },
  "grow-your-business": { art: { prop: "economics" }, tone: "peach" },
  "language-learning": { art: { cast: "zu-wow" }, tone: "mint" },
  "learn-anything": { art: { prop: "quantum-physics" }, tone: "violet" },
  "school-and-college": { art: { prop: "creative-writing" }, tone: "sky" },
};

export function getArtSrc(art: Art): string {
  return "cast" in art ? `/marketing/cast/${art.cast}.svg` : `/marketing/props/${art.prop}.webp`;
}
