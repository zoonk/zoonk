"use client";

import {
  type ProfileAnswerInput,
  type ProfileQuestionView,
} from "@zoonk/core/profile/questions/profile-question-contract";
import { usePlayMissionDone } from "@zoonk/learn/missions/mission-done-context";
import { AboutYouQuestionScreen } from "@zoonk/learn/profile-questions/about-you-question-screen";
import { useFocusDetailThatReplaced } from "../components/list-detail-split";
import { useRouter } from "../i18n/navigation";
import { getPageLanguage } from "../i18n/page-language";
import { answerHere, openingHere } from "../lib/session/tap-answer";
import { answerProfileQuestionAction } from "./about-you-actions";

export function AboutYouQuestion(props: { question: ProfileQuestionView }) {
  const router = useRouter();
  const playMissionDone = usePlayMissionDone();
  useFocusDetailThatReplaced(props.question.id);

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
        router.push("/settings/about-you"),
      );
    }

    return saved;
  };

  return <AboutYouQuestionScreen {...props} onSave={save} />;
}
