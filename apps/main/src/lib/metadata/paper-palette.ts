import { type FeatureTone } from "@/lib/public/feature-marks";
import { type LearnKind } from "@zoonk/learn/_components/kind-tile";
import { type CourseCategory } from "@zoonk/utils/categories";

/**
 * The light theme's tokens in `packages/ui/src/styles/globals.css`, in sRGB because Satori and Pango
 * read no `oklch()`: `edge` is `--border`, `hairline` is `--input` and `paper` is `--card`; only
 * `shadow` is the share pictures' own. Certificates and share cards are always light.
 */
export const PAPER_COLORS = {
  edge: "rgba(0, 0, 0, 0.07)",
  faint: "#6e6e76",
  ground: "#f7f7f6",
  hairline: "rgba(0, 0, 0, 0.13)",
  ink: "#121214",
  muted: "#64646b",
  paper: "#ffffff",
  shadow: "rgba(0, 0, 0, 0.14)",
  success: "#4b95e5",
  successText: "#0b5bae",
  track: "#ebebe8",
} as const;

/** Each subject's `--subject-text` and its `--subject` at the tint's 13%, from `[data-subject]` in globals.css. */
export const SUBJECT_COLORS: Record<CourseCategory, { text: string; tint: string }> = {
  arts: { text: "#774773", tint: "rgba(191, 127, 185, 0.13)" },
  business: { text: "#655b2f", tint: "rgba(166, 152, 96, 0.13)" },
  communication: { text: "#32607d", tint: "rgba(101, 160, 198, 0.13)" },
  culture: { text: "#74532f", tint: "rgba(186, 143, 96, 0.13)" },
  economics: { text: "#336840", tint: "rgba(103, 170, 118, 0.13)" },
  engineering: { text: "#355e87", tint: "rgba(105, 157, 210, 0.13)" },
  exams: { text: "#525586", tint: "rgba(141, 146, 210, 0.13)" },
  geography: { text: "#346657", tint: "rgba(104, 167, 147, 0.13)" },
  health: { text: "#854354", tint: "rgba(209, 122, 143, 0.13)" },
  history: { text: "#7f4c2e", tint: "rgba(201, 134, 96, 0.13)" },
  languages: { text: "#874539", tint: "rgba(211, 126, 109, 0.13)" },
  law: { text: "#6d572f", tint: "rgba(176, 148, 96, 0.13)" },
  math: { text: "#326272", tint: "rgba(102, 162, 183, 0.13)" },
  science: { text: "#336466", tint: "rgba(103, 165, 166, 0.13)" },
  society: { text: "#54622f", tint: "rgba(143, 161, 96, 0.13)" },
  tech: { text: "#435a86", tint: "rgba(121, 152, 210, 0.13)" },
};

type MarkColors = { text: string; tint: string };

const NEUTRAL_TILE = "#f2f2f0";

/** Each activity's `--kind-*` with its tile at 15%, as `marketing-marks` draws a feature's tile. */
export const KIND_COLORS: Record<LearnKind, MarkColors> = {
  challenge: { text: "#e27641", tint: "rgba(226, 118, 65, 0.15)" },
  conversation: { text: "#37a69a", tint: "rgba(55, 166, 154, 0.15)" },
  essay: { text: "#37a69a", tint: "rgba(55, 166, 154, 0.15)" },
  lesson: { text: PAPER_COLORS.muted, tint: NEUTRAL_TILE },
  mindMap: { text: "#c95ad1", tint: "rgba(201, 90, 209, 0.15)" },
  mistakes: { text: "#d38d38", tint: "rgba(211, 141, 56, 0.15)" },
  mock: { text: "#e27641", tint: "rgba(226, 118, 65, 0.15)" },
  practice: { text: "#d38d38", tint: "rgba(211, 141, 56, 0.15)" },
  review: { text: "#d38d38", tint: "rgba(211, 141, 56, 0.15)" },
  test: { text: "#e27641", tint: "rgba(226, 118, 65, 0.15)" },
};

/** A feature that isn't an activity: `--foreground` on `--muted`, `--success` or `--brain`. */
export const TONE_COLORS: Record<FeatureTone, MarkColors> = {
  neutral: { text: PAPER_COLORS.ink, tint: NEUTRAL_TILE },
  progress: { text: PAPER_COLORS.success, tint: "rgba(75, 149, 229, 0.15)" },
  reward: { text: "#9274e8", tint: "rgba(146, 116, 232, 0.15)" },
};

/** `--destructive` at 10%, the tint a visitor's worry is drawn on. */
export const WORRY_TINT = "rgba(232, 80, 125, 0.1)";
