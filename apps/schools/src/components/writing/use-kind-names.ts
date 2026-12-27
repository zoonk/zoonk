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
