import { type CourseCategory } from "@zoonk/utils/categories";

/**
 * Bump it when new images would look different. Stored images are never redrawn on their own:
 * that's a person's call, and this version is how they find an older style's images.
 */
export const IMAGE_STYLE_VERSION = 5;

/**
 * A hook or step picture is landscape, leaving room on a phone for the words and options under it,
 * and costs less than 1024x1280 portrait (158 output tokens against 173 on gpt-image-2.5-flare, 2
 * Nov 2026). A picture that is an answer option is square, since options sit in a grid (196 tokens).
 */
export const IMAGE_SIZES = { landscape: "1536x1024", square: "1024x1024" } as const;

export type ImageCanvas = keyof typeof IMAGE_SIZES;

/**
 * Each subject keeps its colors in every image, so a course looks like one course. Hex values
 * anchor the names for the image model; the names do most of the work. No accent is red or pink:
 * the accent marks what a picture highlights, and red means a wrong answer in the app.
 */
export type ImagePalette = {
  key: string;
  colors: readonly string[];
  accent: string;
  /** What a drawn diagram strokes its lines in, where the third color is too light for them. */
  lines?: string;
};

type PaletteKey = CourseCategory | "general";

const PALETTES: Readonly<Record<PaletteKey, Omit<ImagePalette, "key">>> = {
  arts: {
    accent: "amber (#FBBF24)",
    colors: ["soft violet (#B69CF0)", "pale lilac (#EFE8FD)", "warm gray (#78716C)"],
  },
  business: {
    accent: "amber (#FBBF24)",
    colors: ["dusty navy (#5B6B9A)", "pale cream (#FBF3E0)", "warm gray (#78716C)"],
  },
  communication: {
    accent: "amber (#FBBF24)",
    colors: ["soft sky blue (#7DB8F2)", "pale blue (#E3F0FD)", "slate gray (#64748B)"],
  },
  culture: {
    accent: "turquoise (#1FB5A8)",
    colors: ["saffron (#F2B45A)", "pale peach (#FDEEDB)", "soft plum (#8E6C8A)"],
  },
  economics: {
    accent: "amber (#FBBF24)",
    colors: ["soft green (#7FC8A0)", "pale mint (#E3F4EA)", "slate gray (#64748B)"],
  },
  engineering: {
    accent: "safety orange (#F59E0B)",
    colors: ["steel blue (#7A9CC6)", "pale steel (#E3EAF3)", "charcoal (#334155)"],
  },
  exams: {
    accent: "pencil yellow (#F6C945)",
    colors: ["ink blue (#5B7BD5)", "paper white (#F7F5EF)", "graphite gray (#4B5563)"],
  },
  general: {
    accent: "amber (#FBBF24)",
    colors: ["soft indigo (#8B93F8)", "pale lavender (#E4E6FD)", "slate gray (#64748B)"],
  },
  geography: {
    accent: "sunflower yellow (#F8C630)",
    colors: ["sea blue (#6BB5D8)", "sand (#F3E7C9)", "leaf green (#8CC084)"],
    lines: "slate gray (#64748B)",
  },
  health: {
    accent: "teal (#14B8A6)",
    colors: ["soft rose (#F4A6B4)", "pale blush (#FDE8EC)", "slate gray (#64748B)"],
  },
  history: {
    accent: "deep teal (#0F766E)",
    colors: ["terracotta (#D08C6B)", "parchment (#F6ECDC)", "warm brown (#8B6B4E)"],
  },
  languages: {
    accent: "teal (#14B8A6)",
    colors: ["soft indigo (#6E6CD8)", "pale lavender (#E6E4FB)", "warm yellow (#F8D26A)"],
    lines: "slate gray (#64748B)",
  },
  law: {
    accent: "gold (#D4A72C)",
    colors: ["slate navy (#5A6A8A)", "pale stone (#ECEAE4)", "warm gray (#78716C)"],
  },
  math: {
    accent: "sunflower yellow (#F8C630)",
    colors: ["soft teal (#5CC8C2)", "pale mint (#DDF4F2)", "slate gray (#64748B)"],
  },
  science: {
    accent: "amber (#FBBF24)",
    colors: ["soft indigo (#8B93F8)", "pale lavender (#E4E6FD)", "slate gray (#64748B)"],
  },
  society: {
    accent: "sunflower yellow (#F8C630)",
    colors: ["soft sage (#9DBF9E)", "pale sage (#E8F1E8)", "slate gray (#64748B)"],
  },
  tech: {
    accent: "lime green (#84CC16)",
    colors: ["soft blue (#6FA8F5)", "pale sky (#E0ECFD)", "charcoal (#334155)"],
  },
};

function isPaletteKey(value: string): value is PaletteKey {
  return value in PALETTES;
}

/** Unknown or missing categories share one. */
export function getImagePalette(category: string | null | undefined): ImagePalette {
  const key = category && isPaletteKey(category) ? category : "general";
  return { key, ...PALETTES[key] };
}
