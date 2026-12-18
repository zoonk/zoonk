"use client";

import { useExtracted } from "next-intl";
import { type ProfileQuestion, type ProfileQuestionPlace } from "./profile-draft";

export function useProfileQuestionTitle(question: ProfileQuestion): string {
  const t = useExtracted();

  switch (question) {
    case "work":
      return t("What do you do now?");
    case "tools":
      return t("Which apps and tools do you use most?");
    case "studies":
      return t("What have you studied?");
    case "watch":
      return t({
        description: "Shows, films, sports or videos. Translate as a natural question.",
        message: "What do you like to watch?",
      });
    case "listen":
      return t({
        description: "Music, podcasts or audiobooks. Translate as a natural question.",
        message: "What do you like to listen to?",
      });
    case "play":
      return t({
        description:
          "Sports and games, not instruments: music has its own option elsewhere. Translate as a natural question.",
        message: "What do you like to play?",
      });
    case "read":
      return t({
        description: "Books, news, comics or sites. Translate as a natural question.",
        message: "What do you like to read?",
      });
    case "activities":
      return t({
        description:
          "Hobbies and things the learner does for fun. Translate as a natural question.",
        message: "What do you like to do?",
      });
    case "conditions":
      return t({
        description: "Asks about health conditions or disabilities that affect learning.",
        message: "Do any of these apply to you?",
      });
    case "learningSupport":
      return t("How do you learn best?");
    case "addressForm":
      return t({
        description:
          "Asks which grammatical forms (feminine, masculine or neutral wording) the app should use for words about the learner, such as 'you're right'. Not a question about pronouns or identity. Translate as a natural, friendly question.",
        message: "How should we address you?",
      });
    default:
      return question satisfies never;
  }
}

export function useProfileQuestionDescription(
  question: ProfileQuestion,
  from: ProfileQuestionPlace,
): string | null {
  const t = useExtracted();

  switch (question) {
    case "work":
      return t("We use this to pick examples you’ll care about.");
    case "studies":
      return t("Past or present, finished or not.");
    case "conditions":
      return from === "settings"
        ? t({
            description:
              "Under the question about health conditions on the About you settings page: picking one is optional and changes how lessons are written.",
            message: "Optional. Your lessons adapt to what you pick.",
          })
        : t(
            "Optional. We use what you pick to adapt the content to your needs. You can remove it anytime in Settings.",
          );
    case "learningSupport":
      return t({
        description: "Under the question about how the learner learns best: answering is optional.",
        message: "Optional.",
      });
    case "tools":
    case "watch":
    case "listen":
    case "play":
    case "read":
    case "activities":
    case "addressForm":
      return null;
    default:
      return question satisfies never;
  }
}
