import { readWords } from "@/lib/laws";
import { getRequiredPath } from "@/lib/required-paths";
import { type LawCard } from "@zoonk/core/requirements/requirement-contract";
import { type readLawList } from "@zoonk/core/teams/required/law-list";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { LearnLink } from "@zoonk/learn/learn-link";
import { useExtracted } from "next-intl";
import { type z } from "zod";

export type WayTaught = z.output<typeof readLawList.output>["laws"][number]["taught"];

export function useNoCourseLabel(): (taught: Exclude<WayTaught, "here">) => string {
  const t = useExtracted();

  return (taught) => {
    if (taught === "soon") {
      return t({
        description: "Beside a course on a law that we're still writing.",
        message: "Soon",
      });
    }

    if (taught === "noCourse") {
      return t({
        description: "Beside a training a law asks for that Zoonk has no course on.",
        message: "No course yet",
      });
    }

    return taught === "inPerson"
      ? t({
          description: "Beside a training that a person has to teach, never a screen.",
          message: "Taught in person",
        })
      : t({
          description:
            "Beside a training a law asks for with more hours than our course has, so the company gives it another way.",
          message: "Given another way",
        });
  };
}

/** Only some cities ask for more than our course has, and this company didn't say which is its own. */
export function AddCity({ company }: { company: string }) {
  const t = useExtracted();

  return (
    <LearnLink
      className="hit-area relative self-start text-sm font-medium underline underline-offset-4"
      href={getRequiredPath(company, "/check")}
    >
      {t({
        description:
          "Link under a training that takes more hours in some cities, for a company that didn't say its city.",
        message: "Only some cities ask for that many hours. Add yours",
      })}
    </LearnLink>
  );
}

export function NoCourseNote({ card, taught }: { card: LawCard; taught: WayTaught }) {
  const t = useExtracted();
  const locale = useAppLocale();

  if (taught === "noCourse") {
    return (
      <p className="text-muted-foreground max-w-prose text-sm">
        {t({
          description: "On the page of a training a law asks for that Zoonk has no course on.",
          message:
            "We don’t have this course yet. When your people take it somewhere else, record who and when, and we’ll keep the dates.",
        })}
      </p>
    );
  }

  if (taught === "soon") {
    return (
      <p className="text-muted-foreground max-w-prose text-sm">
        {t({
          description: "On the page of a course on a law that we haven't finished writing.",
          message:
            "We’re still writing this course. If your people take it another way, record who and when, and we’ll keep the dates.",
        })}
      </p>
    );
  }

  if (taught !== "elsewhere") {
    return null;
  }

  return (
    <p className="text-muted-foreground max-w-prose text-sm">
      {t({
        description:
          "On the page of a training whose law sets more hours than our course has. {hours} is one or more whole sentences, such as “At least 2 hours each time, inside working hours.”",
        message:
          "{hours} We don’t have a course that long. Give it another way, record who took it and when, and we’ll keep the dates.",
        values: { hours: readWords(card.time.words, locale) },
      })}
    </p>
  );
}

/** What we couldn't open or settle, in the card's own words. */
export function OpenQuestionNote({ card }: { card: LawCard }) {
  const locale = useAppLocale();

  return card.basis === "maybe" ? (
    <p className="max-w-prose">{readWords(card.who.words, locale)}</p>
  ) : null;
}
