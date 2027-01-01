import { type LineRange } from "@zoonk/utils/code-fence";

/** One page or file of what a company gave us, as Markdown. */
export type MaterialPage = {
  /** Its attachments, in the order the text numbers them: `[picture 1]` is the first. */
  pictureIds: readonly string[];
  text: string;
  title: string;
  url: string | null;
};

/**
 * `commands` is what someone types and `output` what comes back. `text` is in a block of its own and
 * neither, such as a drawing or a prompt to paste. A `table` has a row on each line, its names first.
 */
export type BlockKind = "commands" | "file" | "output" | "table" | "text";

export type MaterialBlock = {
  code: string;
  /** Under a heading that says people can skip it. */
  isOptional: boolean;
  kind: BlockKind;
  language: string;
  marked: LineRange[];
  /** Where the file is, as the page names it. Blank for code in no named file. */
  name: string;
  /** From 1, through all of a lesson's pages. */
  number: number;
  /** A table's cells, row by row, its names first. */
  rows?: string[][];
};

/** A page's text in turn: words as written, and blocks by their number. */
export type MaterialPiece = { block: number } | { words: string };

export type Material = {
  blocks: MaterialBlock[];
  pages: { pieces: MaterialPiece[]; title: string; url: string | null }[];
};

/** A page's own video, whose moments are among the lesson's pictures. */
export type MaterialVideo = {
  /** The part each of those pictures stands for, by its attachment. */
  moments: Readonly<Record<string, { end: number; start: number }>>;
  /** What stands for all of it. */
  posterId: string;
  /** Its player, from the start. */
  url: string;
};

/** Stands where lines of a file were left out. */
export const GAP = "⋯";

/** Why something the material has isn't on a screen, which whoever reads the draft can check. */
export const LEFT_OUT_REASONS = [
  "aside",
  "earlier",
  "optional",
  "otherWay",
  /** Nobody said, so its team checks whether people need it. */
  "unsaid",
  "versionControl",
] as const;

export type LeftOutReason = (typeof LEFT_OUT_REASONS)[number];
