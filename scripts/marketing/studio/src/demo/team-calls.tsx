"use client";

import { CallGoals, CallGoalsCount, CallGoalsRow } from "@/components/practice/call-goals";
import { CALL_MINUTES } from "@zoonk/core/practice/call/call-minutes";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { LiveCallScreen } from "@zoonk/learn/live-call/live-call-screen";
import { useExtracted } from "next-intl";
import { type ComponentProps } from "react";
import { DemoHost } from "./demo-host";
import { toStillCall } from "./still-call";
import { useHotelGoals, useSofaGoals } from "./team-goals";

type CallProps = ComponentProps<typeof LiveCallScreen>;

const ignore = () => null;

function PracticeCall({
  goals,
  title,
  ...shown
}: Pick<CallProps, "call" | "character" | "title"> & { goals: readonly string[] }) {
  const met = { done: goals.map((_, index) => index === 0), goals };

  return (
    <DemoHost fullScreen>
      <LiveCallScreen
        above={<CallGoalsRow {...met} />}
        aside={{
          children: <CallGoals {...met} />,
          label: title,
          meta: <CallGoalsCount {...met} />,
        }}
        language={useAppLocale()}
        onEnd={ignore}
        onHelp={ignore}
        saving={null}
        timedMinutes={CALL_MINUTES}
        title={title}
        {...shown}
      />
    </DemoHost>
  );
}

/** A customer who wants something and hasn't said it yet. */
export function SofaCall() {
  const t = useExtracted("teamDemo");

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
      call={toStillCall({ characterSpeaking: true, elapsedSeconds: 96, turns })}
      character={{ detail: t("A customer"), name: "Diane" }}
      goals={useSofaGoals()}
      title={t("The sofa arrived torn")}
    />
  );
}

export function HotelCall() {
  const t = useExtracted("teamDemo");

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
      call={toStillCall({ characterSpeaking: true, elapsedSeconds: 142, turns })}
      character={{ detail: t("Buys for the Alder Hotel"), name: "Helen" }}
      goals={useHotelGoals()}
      title={t("A hotel wants {share} off", { share: "20%" })}
    />
  );
}
