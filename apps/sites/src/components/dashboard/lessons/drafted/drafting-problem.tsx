import { FieldError } from "@zoonk/ui/components/field";
import { useExtracted } from "next-intl";
import { type DraftingProblem } from "./use-drafting";

/** Why our AI couldn't make a draft. `said` is what's wrong in the material's own words, a thing a line. */
export function useDraftingProblem() {
  const t = useExtracted();

  return function toLine({
    from,
    problem,
    said = "",
  }: {
    from: "language" | "material" | "recording";
    problem: DraftingProblem;
    said?: string;
  }): string {
    const named = said.split("\n").filter(Boolean).join(", ");

    const lines: Record<DraftingProblem, string> = {
      broke: t("That didn’t work, and it cost nothing. Try again."),
      limitReached: t("Your monthly limit is full. An owner can raise it in Billing."),
      limited: t("That’s all for today. Try again tomorrow."),
      madeUp: t({
        description:
          "Our AI wrote something the company's own pages don't say, so its draft wasn't kept or charged. {named} is what it was, such as a command.",
        message:
          "The draft said something your material doesn’t: {named}. We didn’t keep it, and it cost nothing.",
        values: { named },
      }),
      missing: t({
        description:
          "Our AI left out something people need, so its draft wasn't kept or charged. {named} is what it was, such as a file's name or a command.",
        message:
          "The draft left out something people need: {named}. We didn’t keep it, and it cost nothing.",
        values: { named },
      }),
      noLesson: named
        ? t({
            description:
              "What the company gave can't become a lesson. {named} is the one thing that would do it, such as “A picture of the Rules page with one rule on it”.",
            message: "There’s no lesson in this yet. What would do it: {named}",
            values: { named },
          })
        : t("There’s nothing in this for people to do or see."),
      noSteps: t("We couldn’t see anything being done. Film your product in use, start to finish."),
      slow: t("This is taking a while. Your draft will be in Courses."),
      subscriptionNeeded: t("Subscribe to write and change lessons."),
      tooLong: t("That’s over 3 minutes. Film just one thing."),
      tooMuch: t("That’s too much for one. Add only the pages it’s about."),
      unreadable:
        from === "recording"
          ? t("We couldn’t open that video. Try another one.")
          : t({
              description:
                "{named} is the address or file that didn't open, such as help.acme.com/send.",
              message: "We couldn’t open {named}. If it needs a login, send the file instead.",
              values: { named: named || t("one of them") },
            }),
      video: t("This browser can’t open that video. Try another one."),
    };

    return lines[problem];
  };
}

export function DraftingProblemLine(props: Parameters<ReturnType<typeof useDraftingProblem>>[0]) {
  const toLine = useDraftingProblem();
  return <FieldError>{toLine(props)}</FieldError>;
}
