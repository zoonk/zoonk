import { type BrandChangeRow } from "@zoonk/core/brands/changes/list-brand-changes";
import { useExtracted } from "next-intl";

/** What happened to a course or a lesson, for a change that says nothing in words. */
export function useChangeKindWords(): Record<NonNullable<BrandChangeRow["kind"]>, string> {
  const t = useExtracted();

  return {
    archived: t({ description: "Taken away from learners.", message: "Deleted" }),
    created: t({ description: "Something new was made.", message: "Added" }),
    merged: t({ description: "Two problems count as one now.", message: "Merged" }),
    order: t("New order"),
    picture: t({
      description: "A screen got another picture, or lost its own.",
      message: "Picture",
    }),
    release: t({ description: "A new version of a company's product.", message: "New release" }),
    removed: t({ description: "Taken out of something.", message: "Removed" }),
    restored: t({ description: "Brought back after it was deleted.", message: "Brought back" }),
    rewrite: t({ description: "A lesson that is written again.", message: "New version" }),
    separated: t({ description: "Two problems no longer count as one.", message: "Separated" }),
  };
}
