import { readWords } from "@/lib/laws";
import { type LawCard } from "@zoonk/core/requirements/requirement-contract";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useExtracted } from "next-intl";

export type WayTaught = "elsewhere" | "here" | "inPerson" | "soon";

/** In a few words, why a training has no course of ours to open. */
export function useNoCourseLabel(): (taught: "elsewhere" | "inPerson") => string {
  const t = useExtracted();

  return (taught) =>
    taught === "inPerson"
      ? t({
          description: "Beside a training that a person has to teach, never a screen.",
          message: "Taught in person",
        })
      : t({
          description:
            "Beside a training a law asks for with more hours than our course has, so the company gives it another way.",
          message: "Given another way",
        });
}

/** What a company does about a training we have no course for, there or anywhere. */
export function NoCourseNote({ card, taught }: { card: LawCard; taught: WayTaught }) {
  const t = useExtracted();
  const locale = useAppLocale();

  if (taught !== "elsewhere" && taught !== "inPerson") {
    return null;
  }

  return (
    <p className="text-muted-foreground max-w-prose text-sm">
      {taught === "inPerson"
        ? t({
            description: "On the page of a training that a person has to teach.",
            message:
              "A person has to teach this one. Record who taught it and when, and we’ll keep the dates.",
          })
        : t({
            description:
              "On the page of a training whose law sets more hours than our course has. {hours} is one or more whole sentences, such as “At least 2 hours each time, inside working hours.”",
            message:
              "{hours} We don’t have a course that long. Give it another way, record who took it and when, and we’ll keep the dates.",
            values: { hours: readWords(card.time.words, locale) },
          })}
    </p>
  );
}
