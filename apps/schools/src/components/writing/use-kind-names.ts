import { type WritingKind } from "@zoonk/ai/tasks/schools/writing-task-schema";
import { useExtracted } from "next-intl";

/** What each kind of text a student writes is called. */
export function useKindNames(): Record<WritingKind, string> {
  const t = useExtracted();

  return {
    letter: t({ description: "[noun] A letter a student writes to someone.", message: "Letter" }),
    news: t({
      description: "[noun] A piece of news a student writes, such as for the school's paper.",
      message: "News",
    }),
    opinion: t({ description: "[noun] A text that argues for something.", message: "Opinion" }),
    poem: t({ description: "[noun] A poem a student writes.", message: "Poem" }),
    report: t({
      description: "[noun] A text that explains something, such as a lab report.",
      message: "Explanation",
    }),
    story: t({ description: "[noun] A made-up or true story a student writes.", message: "Story" }),
  };
}

/** What a teacher says a text is: one of our kinds, one read for points of their own, or any. */
export type TextKind = WritingKind | "any" | "own";

export function useTextKindNames(): Record<TextKind, string> {
  const t = useExtracted();

  return {
    ...useKindNames(),
    any: t({
      description: "[text] A text a class writes that may be of any kind, a letter or a story.",
      message: "Any kind",
    }),
    own: t({
      description: "[button] A teacher's own points to read a text for.",
      message: "My own points",
    }),
  };
}
