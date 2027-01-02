"use client";

import { useExtracted } from "next-intl";

export function useCourseRefusals() {
  const t = useExtracted();

  const limitFull = t({
    description: "Why nothing was written: the company set a limit for AI each month.",
    message: "Your limit on AI for this month is full.",
  });

  return {
    badAddress: t("Nobody outside your network can open that address."),
    documentGone: t("One of those documents isn’t there anymore."),
    documentUnread: t("Some pages of that document aren’t read. Open it in Documents."),
    freeUsed: t({
      description: "Somebody trying it alone already used what's free.",
      message: "You used your free course. Bring your team in to write more.",
    }),
    keeperOnly: t({
      description:
        "Somebody who writes courses can't write to people. Whoever runs the company or keeps the course can.",
      message: "Ask whoever keeps this course to tell people.",
    }),
    languageTaken: t("It’s already in that language."),
    limitFull,
    namedEnough: t({
      description:
        "Somebody asked for many new courses today and had none of them written. Naming a course's lessons is free, so there's a most for a day.",
      message: "You named a lot of courses today. Write one, or try again tomorrow.",
    }),
    noPlan: t({
      description: "The company has no plan, so nothing new is written.",
      message: "Your company needs a plan to write more.",
    }),
    notReady: t("Say it’s ready first."),
    notTested: t("Its practice changed. Test it again first."),
    openPoints: t("Something you gave us isn’t in the course. Decide on that first."),
    openQuestions: t("A question still needs an answer."),
    paused: t({
      description: "A company used all the AI we let it use before it pays its first bill.",
      message: "AI is paused until your first bill is paid.",
    }),
    stillNaming: t({
      description: "Somebody asked to write a course whose lessons don't have names yet.",
      message: "Its lessons are still being named.",
    }),
    tooLong: t("That’s too long for people to sign. Pick a shorter document."),
    tooMany: t("That’s a lot for one day. Try again tomorrow."),
    unchecked: t("Check the course first."),
    unread: t("Open every lesson first."),
    unwritten: t("Some lessons aren’t ready yet."),
  };
}
