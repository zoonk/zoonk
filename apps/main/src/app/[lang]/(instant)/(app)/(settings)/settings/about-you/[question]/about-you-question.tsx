"use client";

import { useRouter } from "@/i18n/navigation";
import { getPageLanguage } from "@/i18n/page-language";
import { answerHere, openingHere } from "@/lib/session/tap-answer";
import { type ProfileQuestionView } from "@zoonk/core/profile/questions/profile-question-contract";
import { AboutYouQuestionScreen } from "@zoonk/learn/profile-questions/about-you-question-screen";
import { useFocusQuestionThatReplaced } from "../about-you-split";
import { answerProfileQuestionAction } from "../actions";

export function AboutYouQuestion(props: { memoryEnabled: boolean; question: ProfileQuestionView }) {
  const router = useRouter();
  useFocusQuestionThatReplaced(props.question.id);

  return (
    <AboutYouQuestionScreen
      {...props}
      onSave={async (input) => {
        const answered = await answerHere(
          answerProfileQuestionAction(input, getPageLanguage()),
          openingHere(),
        );

        if (typeof answered === "string") {
          return answered === "left";
        }

        const saved = answered.answer;

        if (saved) {
          router.push("/settings/about-you");
        }

        return saved;
      }}
    />
  );
}
