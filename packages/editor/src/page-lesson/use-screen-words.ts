"use client";

import { type DraftScreen, type LessonKind } from "@zoonk/core/brands/lesson-drafts/draft-contract";
import { type DraftProblem } from "@zoonk/core/brands/lesson-drafts/draft-problem";
import { MAX_COMPANY_SCREENS } from "@zoonk/core/brands/lessons/contract";
import { PAGE_LESSON_LIMITS } from "@zoonk/core/brands/lessons/page-lesson-limits";
import { withoutBold } from "@zoonk/utils/bold-parts";
import { useExtracted } from "next-intl";

export function useScreenName() {
  const t = useExtracted();

  return (screen: DraftScreen, place: number): string => {
    const line = "question" in screen ? screen.question : screen.text;
    const words = withoutBold(line).trim();

    return words
      ? t({
          description:
            "[numbered-label] A screen of a lesson. {place} is its number and {words} the line on it.",
          message: "{place}. {words}",
          values: { place: String(place), words },
        })
      : t("Screen {place}", { place: String(place) });
  };
}

type Line = { example: string; label: string };

export function useLineWords({
  kind,
  place,
}: {
  kind: LessonKind;
  place: "first" | "last" | "middle";
}): Line {
  const t = useExtracted();

  const words: Record<LessonKind, Record<typeof place, Line>> = {
    howTo: {
      first: {
        example: t({
          description:
            "Example of the first line of a lesson on sending an invoice, under a picture of the finished thing.",
          message: "In two minutes you’ll have this: an invoice your client can pay.",
        }),
        label: t({
          description:
            "Asks what the first picture of a how-to lesson shows: the finished thing people will have.",
          message: "What will they have at the end?",
        }),
      },
      last: {
        example: t({
          description:
            "Example of the last line of a lesson on sending an invoice, under a picture of it sent.",
          message: "Sent. You’ll get an email when it’s paid.",
        }),
        label: t({
          description: "Asks what the last picture of a how-to lesson shows: the task done.",
          message: "What do they have now?",
        }),
      },
      middle: {
        example: t({
          description:
            "Example of a step's line in a lesson on sending an invoice, under a screenshot with a button ringed.",
          message: "Pick who pays, then press Send.",
        }),
        label: t("What do they do here?"),
      },
    },
    why: {
      first: {
        example: t({
          description:
            "Example of the first line of a lesson that sells an invoicing product: a problem people know.",
          message: "Friday again, and three clients still haven’t paid.",
        }),
        label: t({
          description:
            "Asks for the first line of a lesson on why a product is worth it: the problem people have without it.",
          message: "What goes wrong today?",
        }),
      },
      last: {
        example: t({
          description:
            "Example of the last line of a lesson that sells an invoicing product: life with it.",
          message: "Fridays are yours again.",
        }),
        label: t({
          description:
            "Asks for the last line of a lesson on why a product is worth it: what life is like with it.",
          message: "What is it like now?",
        }),
      },
      middle: {
        example: t({
          description:
            "Example of a middle line of a lesson that sells an invoicing product: what the product does.",
          message: "Reminders go out on their own, so you never have to ask.",
        }),
        label: t({
          description:
            "Asks for a middle line of a lesson on why a product is worth it: what the product does here.",
          message: "What does it do for them?",
        }),
      },
    },
  };

  return words[kind][place];
}

export function useProblemWords() {
  const t = useExtracted();

  const words: Record<DraftProblem["code"], string> = {
    addScreen: t("Add one more screen. A lesson has at least two."),
    answerNext: t("Put the screen with the answer right after this one."),
    caseCount: t("Use {min} to {max} cases.", {
      max: String(PAGE_LESSON_LIMITS.cases),
      min: String(PAGE_LESSON_LIMITS.minCases),
    }),
    commandFirst: t("Start with only what it prints. The command comes later."),
    emptyGroup: t("Put a case here."),
    endOnProduct: t("End on a picture or code. Move this one earlier."),
    fillIn: t("Fill this in."),
    notAddress: t("Type a web address, an email or a phone number."),
    notNumber: t("Type a number, like 35%."),
    oneRight: t("Mark the right one."),
    oneUnit: t("Use the same unit in every bar."),
    openOnResult: t("Start with the result: a picture, or what it prints. Move this one later."),
    pickCover: t("Pick a cover."),
    pickPicture: t("Add a picture."),
    tooLong: t("Too long to read at a glance. Cut it down."),
    tooManyGuesses: t("Take one out. A lesson has {count} guesses at most, or one sort.", {
      count: String(PAGE_LESSON_LIMITS.guesses),
    }),
    tooManyScreens: t("Take some out: a lesson has {count} screens at most.", {
      count: String(MAX_COMPANY_SCREENS),
    }),
    tooManyWords: t("Show something on one of these. At most {count} screens are words alone.", {
      count: String(PAGE_LESSON_LIMITS.words),
    }),
    twoButtons: t("The lesson’s own button is here already. Take this link out."),
  };

  return (code: DraftProblem["code"]) => words[code];
}
