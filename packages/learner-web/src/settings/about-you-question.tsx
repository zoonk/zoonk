"use client";

import {
  type ProfileAnswerInput,
  type ProfileQuestionView,
} from "@zoonk/core/profile/questions/profile-question-contract";
import { usePlayMissionDone } from "@zoonk/learn/missions/mission-done-context";
import { AboutYouQuestionScreen } from "@zoonk/learn/profile-questions/about-you-question-screen";
import { useSearchParams } from "next/navigation";
import { useRouter } from "../i18n/navigation";
import { getPageLanguage } from "../i18n/page-language";
import { ORIGIN_PARAM, TODAY_PATH } from "../lib/lessons/lesson-origin";
import { answerHere, openingHere } from "../lib/session/tap-answer";
import { answerProfileQuestionAction } from "./about-you-actions";
import { useFocusQuestionThatReplaced } from "./about-you-split";

export function AboutYouQuestion(props: { memoryEnabled: boolean; question: ProfileQuestionView }) {
  const router = useRouter();
  const playMissionDone = usePlayMissionDone();
  const askedByToday = useSearchParams().get(ORIGIN_PARAM) === TODAY_PATH;
  useFocusQuestionThatReplaced(props.question.id);

  const save = async (input: ProfileAnswerInput) => {
    const answered = await answerHere(
      answerProfileQuestionAction(input, getPageLanguage()),
      openingHere(),
    );

    if (typeof answered === "string") {
      return answered === "left";
    }

    const saved = answered.answer !== null;

    if (saved) {
      playMissionDone(answered.answer?.onboardingMissions, () =>
        router.push(askedByToday ? TODAY_PATH : "/settings/about-you"),
      );
    }

    return saved;
  };

  return <AboutYouQuestionScreen {...props} canSkip={askedByToday} onSave={save} />;
}
