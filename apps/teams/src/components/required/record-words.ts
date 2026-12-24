import { type ProofRecord } from "@zoonk/core/teams/proof/inspector";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { formatIsoDate } from "@zoonk/utils/date-format";
import { getFormattingLocale } from "@zoonk/utils/locale";
import { useExtracted } from "next-intl";

/** A day in a record always has its year: it's read long after. */
export function useRecordDay(): (isoDate: string | null) => string {
  const locale = useAppLocale();

  return (isoDate) =>
    isoDate ? formatIsoDate({ isoDate, locale, today: isoDate, year: "always" }) : "";
}

export function useLanguageName(): (language: string | null) => string {
  const locale = useAppLocale();
  const names = new Intl.DisplayNames([getFormattingLocale(locale)], { type: "language" });
  return (language) => (language ? (names.of(language) ?? language) : "");
}

/** How somebody was signed in when they finished, which is part of what a record is worth. */
export function useSignInName(): (way: string | null) => string {
  const t = useExtracted();

  const ways: Record<string, string> = {
    apple: "Apple",
    google: "Google",
    otp: t({
      description: "How somebody signed in: with a code sent to their email.",
      message: "Email code",
    }),
  };

  return (way) =>
    way
      ? (ways[way] ?? way)
      : t({
          description: "How somebody signed in, when nobody wrote it down.",
          message: "Not kept",
        });
}

/** What stands behind a record, in words: who measured it, and who only told us. */
export function useRecordShows(): (record: ProofRecord) => string {
  const t = useExtracted();
  const day = useRecordDay();

  return ({ confirmedBy, doneOn, fileName, source, taught }) => {
    if (source === "inPerson" || (source === "here" && taught?.by)) {
      // Its own column says that day already, unless this part was taught on another.
      if (!taught?.on || taught.on === doneOn) {
        return t({
          description:
            "What a record of training shows, about one a person taught in a room. {name} taught it, at {place}.",
          message: "Taught in person by {name}, {place}",
          values: { name: taught?.by ?? "", place: taught?.at ?? "" },
        });
      }

      return t({
        description:
          "What a record of training shows, about one a person taught in a room. {name} taught it, at {place}, on {day}.",
        message: "Taught in person by {name}, {place}, {day}",
        values: { day: day(taught.on), name: taught.by ?? "", place: taught.at ?? "" },
      });
    }

    if (source === "beforeZoonk") {
      return t({
        description:
          "What a record of training shows, about one from before the company used Zoonk. {file} is the list it came from and {name} who added it.",
        message: "From before Zoonk, as {name} added it from {file}",
        values: {
          file:
            fileName ?? t({ description: "A list with no file name.", message: "a pasted list" }),
          name: confirmedBy ?? "",
        },
      });
    }

    if (source === "elsewhere") {
      return t({
        description:
          "What a record of training shows, about a certificate from another school. {name} works at the company and accepted it.",
        message: "Taught elsewhere, checked by {name}",
        values: { name: confirmedBy ?? "" },
      });
    }

    return t({
      description: "What a record of training shows, about a course finished here.",
      message: "Every lesson finished here",
    });
  };
}

/** How it was signed and when, or nothing for one nobody had to sign. */
export function useSignedWords(): (record: ProofRecord) => string {
  const t = useExtracted();
  const day = useRecordDay();

  return ({ signed }) => {
    if (!signed) {
      return "";
    }

    const values = { day: day(signed.on) };

    const ways = {
      drawn: t({
        description: "How somebody signed a company's policy: with a finger, on a screen.",
        message: "{day}, by hand on a screen",
        values,
      }),
      paper: t({
        description: "How somebody signed a training: on paper, and its photo is kept.",
        message: "{day}, on paper",
        values,
      }),
      tap: t({
        description: "How somebody signed a company's policy: with a tap on a button.",
        message: "{day}, with a tap",
        values,
      }),
      typed: t({
        description: "How somebody signed a company's policy: by typing their name.",
        message: "{day}, typed name",
        values,
      }),
    };

    return ways[signed.how];
  };
}
