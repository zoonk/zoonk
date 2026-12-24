"use client";

import { useExtracted } from "next-intl";

/** What a change to a course says when it can't be done, by the reason core gives. */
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
    noPlan: t({
      description: "The company has no plan, so nothing new is written.",
      message: "Your company needs a plan to write more.",
    }),
    notReady: t("Say it’s ready first."),
    notTested: t("Its practice changed. Test it again first."),
    openPoints: t("Your document says something the course doesn’t. Decide on that first."),
    openQuestions: t("A question still needs an answer."),
    paused: t({
      description: "A company used all the AI we let it use before it pays its first bill.",
      message: "AI is paused until your first bill is paid.",
    }),
    tooLong: t("That’s too long for people to sign. Pick a shorter document."),
    tooMany: t("That’s a lot for one day. Try again tomorrow."),
    unread: t("Open every lesson first."),
    unwritten: t("Some lessons are still being written."),
  };
}
