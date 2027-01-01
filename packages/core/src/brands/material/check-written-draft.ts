import { type CompanyLesson } from "@zoonk/ai/tasks/brands/write-company-lesson";
import { type LessonNote } from "../draft-asks/contract";
import { type LessonDraft } from "../lesson-drafts/draft-contract";
import { findMadeUp } from "./check-made-up";
import { listLeftOut } from "./check-missing";
import { type Material, type MaterialBlock } from "./material-contract";

const MOST_SHOWN = 160;
const MOST_NAMED = 3;

/** Why a lesson isn't kept, in words its team reads. Whoever asked isn't billed for it. */
export class UnfitLessonError extends Error {
  override name = "UnfitLessonError";
  readonly problem: "madeUp" | "noLesson";
  readonly said: string;

  constructor(problem: UnfitLessonError["problem"], said: string) {
    super(`A company's lesson isn't kept: ${problem}`);
    this.problem = problem;
    this.said = said;
  }
}

const toShown = (code: string) => (code.trim().split("\n")[0] ?? "").slice(0, MOST_SHOWN);
const listNames = (names: readonly string[]) => [...new Set(names)].slice(0, MOST_NAMED).join("\n");

/**
 * What the draft leaves out, each with its reason, what nobody gave one for first. Throws for one its
 * material doesn't bear out.
 */
export function checkWrittenDraft({
  draft: { screens },
  earlier,
  lesson,
  material,
}: {
  draft: LessonDraft;
  earlier: readonly MaterialBlock[];
  lesson: CompanyLesson;
  material: Material;
}): LessonNote[] {
  if (screens.length === 0) {
    throw new UnfitLessonError("noLesson", lesson.needs);
  }

  const known = { ...material, blocks: [...material.blocks, ...earlier] };
  const madeUp = findMadeUp({ material: known, screens });

  if (madeUp.length > 0) {
    throw new UnfitLessonError("madeUp", listNames(madeUp.map(({ text }) => toShown(text))));
  }

  const leftOut = listLeftOut({
    material,
    said: lesson.leftOut.map(({ code, why }) => ({ block: code, reason: why })),
    screens,
  });

  const byNumber = new Map(material.blocks.map((block) => [block.number, block]));

  return leftOut
    .toSorted((one, other) => Number(other.reason === "unsaid") - Number(one.reason === "unsaid"))
    .flatMap(({ block: number, reason }) => {
      const block = byNumber.get(number);
      return block ? { name: block.name, reason, text: toShown(block.code) } : [];
    });
}
