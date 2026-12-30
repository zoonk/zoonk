import { FieldError } from "@zoonk/ui/components/field";
import { useExtracted } from "next-intl";
import { type DraftingProblem } from "./use-drafting";

/** What happened and what to do about it. A draft that didn't work cost nothing. */
export function DraftingProblemLine({
  from,
  problem,
}: {
  from: "language" | "page" | "recording";
  problem: DraftingProblem;
}) {
  const t = useExtracted();

  const lines: Record<DraftingProblem, string> = {
    broke: t("That didn’t work, and it cost nothing. Try again."),
    limitReached: t("Your monthly limit is full. An owner can raise it in Billing."),
    limited: t("That’s all for today. Try again tomorrow."),
    noPictures: t("That page has no pictures to show. Film it once instead."),
    noSteps:
      from === "page"
        ? t("None of that page’s pictures show how to do it. Film it once instead.")
        : t("We couldn’t see anything being done. Film your product in use, start to finish."),
    slow: t("This is taking a while. Your draft will be in Lessons."),
    subscriptionNeeded: t("Subscribe to write and change lessons."),
    tooLong: t("That’s over 3 minutes. Film just one thing."),
    unreadable:
      from === "page"
        ? t("We couldn’t open that page. It has to open for anyone, without signing in.")
        : t("We couldn’t open that video. Try another one."),
    video: t("This browser can’t open that video. Try another one."),
  };

  return <FieldError>{lines[problem]}</FieldError>;
}
