"use client";

import { type LanguageConversationView } from "@zoonk/core/language/conversations/conversation-contract";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { ConversationLive } from "@zoonk/learn/language/conversation/conversation-live";
import { useExtracted } from "next-intl";
import { type ComponentProps } from "react";
import { DemoHost } from "./demo-host";
import { toStillCall } from "./still-call";
import { useHotelGoals, useSofaGoals } from "./team-goals";

function PracticeCall({
  call,
  character,
  goals,
  minutes,
  title,
}: {
  call: ComponentProps<typeof ConversationLive>["call"];
  character: { name: string; role: string };
  goals: readonly string[];
  minutes: LanguageConversationView["minutes"];
  title: string;
}) {
  const conversation: LanguageConversationView = {
    challenge: null,
    character: { ...character, place: "" },
    exam: null,
    examTask: null,
    goalId: null,
    hints: [],
    id: "00000000-0000-4000-8000-0000000004b1",
    kind: "practice",
    level: "B1",
    locked: false,
    minutes,
    objectives: goals.map((label) => ({ description: "", label, met: false })),
    openingLine: "",
    result: null,
    runningMockId: null,
    situation: "",
    status: "ready",
    targetLanguage: useAppLocale(),
    title,
    unit: null,
  };

  return (
    <DemoHost fullScreen>
      <ConversationLive
        call={call}
        conversation={conversation}
        grading={false}
        onEnd={() => null}
      />
    </DemoHost>
  );
}

/** A customer who wants something and hasn't said it yet. */
export function SofaCall() {
  const t = useExtracted("teamDemo");
  const goals = useSofaGoals();

  const turns = [
    { speaker: "character" as const, text: t("Ten days. No. No, that doesn’t work.") },
    { speaker: "learner" as const, text: t("When do you need it by?") },
    {
      speaker: "character" as const,
      text: t("Saturday. My mother turns eighty and eleven people are coming to my house."),
    },
    {
      speaker: "learner" as const,
      text: t(
        "Then ten days is no use to you. The same sofa is on display in our shop. It could be with you on Friday.",
      ),
    },
    { speaker: "character" as const, text: t("On display? So people have been sitting on it?") },
  ];

  return (
    <PracticeCall
      call={toStillCall({
        characterSpeaking: true,
        elapsedSeconds: 96,
        metLabels: goals.slice(0, 1),
        turns,
      })}
      character={{ name: "Diane", role: t("Her sofa arrived torn") }}
      goals={goals}
      minutes={4}
      title={t("The sofa arrived torn")}
    />
  );
}

export function HotelCall() {
  const t = useExtracted("teamDemo");
  const goals = useHotelGoals();

  const turns = [
    {
      speaker: "character" as const,
      text: t("It’s simple. Twenty percent, or I go with the other shop."),
    },
    { speaker: "learner" as const, text: t("What would going with them look like?") },
    {
      speaker: "character" as const,
      text: t("Well. They can’t deliver before April, and we open on March 1."),
    },
    {
      speaker: "learner" as const,
      text: t("We can have all forty in the rooms by February 20. I could do forty-four."),
    },
    { speaker: "character" as const, text: t("Hmm.") },
  ];

  return (
    <PracticeCall
      call={toStillCall({
        characterSpeaking: true,
        elapsedSeconds: 142,
        metLabels: goals.slice(0, 1),
        turns,
      })}
      character={{ name: "Helen", role: t("Buys for the Alder Hotel") }}
      goals={goals}
      minutes={5}
      title={t("A hotel wants {share} off", { share: "20%" })}
    />
  );
}
