"use client";

import { type FocusTestLengthOffer } from "@zoonk/core/learner/placement/focus-test-contract";
import { useExtracted } from "next-intl";
import { TestOutcome } from "../onboarding/test-outcome";
import { useTestOfferTexts } from "../placement-test/placement-test-offers";
import { TestOffer, type TestPressed } from "../placement-test/test-offer";
import { type FocusTestHost } from "./focus-test-result";
import {
  useFocusTestLine,
  useFocusTestNames,
  useFocusTestTitle,
  useSeeResultLabel,
} from "./use-focus-test-texts";

type OfferChoice = FocusTestLengthOffer["length"] | "firstLesson";

/** Onboarding offers the quick test beside a first lesson; All stages offers every length it has. */
export function FocusTestInvitation({
  failed,
  firstLessonTitle,
  host,
  offers,
  onShown,
  onSkip,
  onStart,
  pressed,
  suggestsFocus,
}: {
  failed: boolean;
  firstLessonTitle: string | null;
  host: FocusTestHost;
  offers: readonly FocusTestLengthOffer[];
  onShown: () => void;
  onSkip: () => void;
  onStart: (length: FocusTestLengthOffer["length"]) => void;
  pressed: TestPressed;
  suggestsFocus: boolean;
}) {
  const t = useExtracted();
  const title = useFocusTestTitle();
  const line = useFocusTestLine();
  const texts = useTestOfferTexts();

  const names = useFocusTestNames();
  const [first] = offers;

  if (!first) {
    return null;
  }

  const loneCard = texts.test<OfferChoice>({
    label: t("Focus test"),
    minutes: first.minutes,
    questions: first.questions,
    value: first.length,
  });

  // Beside each other, the minutes say the size and the full one's line says what it adds.
  const choiceCards = offers.map(({ length, minutes }) => ({
    ...texts.test<OfferChoice>({ label: names[length], minutes, questions: null, value: length }),
    line: length === "wholeCourse" ? line.full : null,
  }));

  const start = (choice: OfferChoice) => (choice === "firstLesson" ? onSkip() : onStart(choice));

  const isChoice = offers.length > 1;

  if (host === "plan") {
    return (
      <TestOffer<OfferChoice>
        cards={isChoice ? choiceCards : [loneCard]}
        description={isChoice ? undefined : line.offer(suggestsFocus)}
        failed={failed}
        initial={first.length}
        onShown={onShown}
        onStart={start}
        other={{ label: t("Not now"), onPress: onSkip }}
        pressed={pressed}
        title={title(suggestsFocus)}
      />
    );
  }

  return (
    <TestOffer<OfferChoice>
      cards={[loneCard, texts.firstLesson(firstLessonTitle)]}
      description={line.offer(suggestsFocus)}
      failed={failed}
      initial={first.length}
      mainLabel={(choice) =>
        choice === "firstLesson"
          ? t("Continue")
          : t({
              description: "[start-button] Button that starts a learning activity.",
              message: "Start",
            })
      }
      onShown={onShown}
      onStart={start}
      pressed={pressed}
      title={texts.startTitle}
    />
  );
}

/** A sitting that's over and not closed yet: the learner came back to it, or closing it failed. */
export function FocusTestEnded({
  failed,
  onFinish,
  pending,
}: {
  failed: boolean;
  onFinish: () => void;
  pending: boolean;
}) {
  const t = useExtracted();
  const seeResult = useSeeResultLabel();

  return (
    <TestOutcome
      busy={pending}
      continueLabel={seeResult}
      failed={failed}
      onContinue={onFinish}
      subject={t("Focus test")}
      title={t("Your answers are saved")}
    />
  );
}
