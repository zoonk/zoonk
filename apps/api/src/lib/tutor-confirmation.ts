import { getBrowserLocale } from "@/i18n/locale";
import { type TutorAnswerRun } from "@zoonk/core/lesson-questions/tutor-answer";
import { type TutorToolOffer } from "@zoonk/core/lesson-questions/tutor-tool-offer-contract";
import { getContentLocale } from "@zoonk/utils/locale";
import { getExtracted } from "next-intl/server";

const LINE_BREAK = "\n\n";

export async function loadConfirmationWords(language: string) {
  const t = await getExtracted({
    locale: getContentLocale(language) ?? (await getBrowserLocale()),
  });

  return {
    chapterTest: (chapter: string) =>
      t("Below is a short test on {chapter}: passing it skips the lessons you already know.", {
        chapter,
      }),
    chooseFocus: t(
      "Below you can choose where to focus, or take a short test that chooses for you.",
    ),
    contentCountry: t("Below you can change the country your lessons are about."),
    conversationCall: t("Below you can start a short practice call whenever you're ready."),
    essay: (subject: string) =>
      t("Below you can see when your plan practices {subject}.", { subject }),
    homeCountry: t("Below you can save where you live for new goals and your examples."),
    logbook: t("Below is your week in review."),
    memory: t("Below you can see and change what I remember about you."),
    mistakes: t("Below is your mistakes notebook, with practice for each one."),
    mockExam: t("Below you can choose a mock exam to take now."),
    plus: t("Below you can subscribe."),
    pronunciation: t("Below you can say again the words that were hard to pronounce."),
    proposal: t("I've put the change to your plan below. Nothing changes until you apply it."),
    startGoal: t("Below you can start it as a new goal."),
    stats: t("Below are your statistics."),
    variety: t("Below you can choose that variety for your buddy and practice calls."),
  };
}

export type ConfirmationWords = Awaited<ReturnType<typeof loadConfirmationWords>>;

function describeOffer({ offer, words }: { offer: TutorToolOffer; words: ConfirmationWords }) {
  switch (offer.kind) {
    case "chapterTest":
      return words.chapterTest(offer.chapterTitle);
    case "essay":
      return words.essay(offer.subject);
    case "contentCountry":
    case "homeCountry":
    case "chooseFocus":
    case "conversationCall":
    case "logbook":
    case "memory":
    case "mistakes":
    case "mockExam":
    case "plus":
    case "pronunciation":
    case "startGoal":
    case "stats":
    case "variety":
      return words[offer.kind];
    default:
      return offer satisfies never;
  }
}

/** The model can end on its tools without words; that answer is done, never an error. */
export function confirmToolsOnly({
  run,
  words,
}: {
  run: TutorAnswerRun;
  words: ConfirmationWords;
}): string | null {
  const lines = [
    ...(run.proposals.length > 0 ? [words.proposal] : []),
    ...run.offers.map((offer) => describeOffer({ offer, words })),
  ];

  return lines.length > 0 ? lines.join(LINE_BREAK) : null;
}
