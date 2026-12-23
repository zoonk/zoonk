"use client";

import {
  BookIcon,
  BriefcaseIcon,
  Gamepad2Icon,
  GraduationCapIcon,
  HeadphonesIcon,
  HeartPulseIcon,
  LightbulbIcon,
  type LucideIcon,
  PartyPopperIcon,
  TvIcon,
  UserRoundIcon,
  WrenchIcon,
} from "lucide-react";
import { useExtracted } from "next-intl";
import { type ABOUT_YOU_GROUPS } from "./about-you-order";
import { type ProfileQuestion } from "./profile-draft";

type GroupId = (typeof ABOUT_YOU_GROUPS)[number]["id"];

export function GroupTitle({ group }: { group: GroupId }) {
  const t = useExtracted();

  switch (group) {
    case "day":
      return t("Your day");
    case "fun":
      return t({
        description: "A group of questions about the learner's hobbies and interests.",
        message: "For fun",
      });
    case "learn":
      return t({
        description:
          "A group with what helps the learner learn, how the app addresses them and the conditions lessons adapt to.",
        message: "How you learn",
      });
    case "more":
      return t({
        description:
          "The last group on the About you page: other notes Zoonk remembers about the learner, such as what they aim for or where they live.",
        message: "More about you",
      });
    default:
      return group satisfies never;
  }
}

export function QuestionName({ question }: { question: ProfileQuestion }) {
  const t = useExtracted();

  switch (question) {
    case "work":
      return t("What you do now");
    case "tools":
      return t("Apps and tools");
    case "studies":
      return t("What you’ve studied");
    case "watch":
      return t({
        description: "What the learner likes to watch.",
        id: "aboutYouWatch",
        message: "What you watch",
      });
    case "listen":
      return t({
        description: "What the learner likes to listen to.",
        id: "aboutYouListen",
        message: "What you listen to",
      });
    case "play":
      return t({
        description: "What the learner likes to play.",
        id: "aboutYouPlay",
        message: "What you play",
      });
    case "read":
      return t({
        description: "What the learner likes to read.",
        id: "aboutYouRead",
        message: "What you read",
      });
    case "activities":
      return t({
        description: "What the learner likes to do for fun.",
        id: "aboutYouDo",
        message: "What you do for fun",
      });
    case "conditions":
      return t({
        description: "Health conditions or disabilities the learner chose to save.",
        message: "Conditions",
      });
    case "learningSupport":
      return t("What helps you learn");
    case "addressForm":
      return t({
        description:
          "Which grammatical forms (feminine, masculine or neutral wording) the app uses for words about the learner.",
        message: "How we address you",
      });
    default:
      return question satisfies never;
  }
}

export const QUESTION_ICONS = {
  activities: PartyPopperIcon,
  addressForm: UserRoundIcon,
  conditions: HeartPulseIcon,
  learningSupport: LightbulbIcon,
  listen: HeadphonesIcon,
  play: Gamepad2Icon,
  read: BookIcon,
  studies: GraduationCapIcon,
  tools: WrenchIcon,
  watch: TvIcon,
  work: BriefcaseIcon,
} satisfies Record<ProfileQuestion, LucideIcon>;
