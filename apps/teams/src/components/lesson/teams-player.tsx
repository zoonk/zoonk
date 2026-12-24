"use client";

import { TeamsLink } from "@/components/app/teams-link";
import { SpeechPlayerProvider } from "@zoonk/learn/speech/speech-player-provider";
import {
  LessonPlayerProvider,
  type LessonPlayerProviderProps,
} from "@zoonk/player/lesson/lesson-player-provider";
import { LessonPlayerShell } from "@zoonk/player/lesson/lesson-player-shell";
import { VisitChoicesProvider } from "@zoonk/player/preview/visit-choices";
import { useExtracted } from "next-intl";
import { useMemo } from "react";

const CALM = { showsStreak: false };
const STRICT = { ...CALM, asksEverything: true };

/**
 * The shared player as a company's pages play it: no days in a row, and what somebody can't do now, such as
 * listen, lasts one visit. Every way out leads to `exit`; the other routes are never shown.
 */
export function TeamsPlayer({
  asksEverything = false,
  exit,
  slots,
  ...props
}: Omit<
  LessonPlayerProviderProps,
  "children" | "linkComponent" | "routes" | "rules" | "slots" | "soundsEnabled"
> & {
  /** A law's course or a check: nothing in it is skipped. */
  asksEverything?: boolean;
  exit: string;
  slots: Pick<NonNullable<LessonPlayerProviderProps["slots"]>, "completion" | "reportMenuItem">;
}) {
  const t = useExtracted();

  const uncheckedReason = t({
    description:
      "Under an answer in somebody's own words that nothing checked, beside the lesson's own answer.",
    message: "Compare it with this one",
  });

  const routes = useMemo(
    () => ({
      exit,
      exitTo: null,
      mistakes: exit,
      nextLesson: null,
      seePlan: () => exit,
      signUp: exit,
    }),
    [exit],
  );

  const allSlots = useMemo(
    () => ({ ...slots, completionKeepsHeader: true, completionTitled: true, uncheckedReason }),
    [slots, uncheckedReason],
  );

  return (
    <VisitChoicesProvider>
      <SpeechPlayerProvider voice={null}>
        <LessonPlayerProvider
          {...props}
          linkComponent={TeamsLink}
          routes={routes}
          rules={asksEverything ? STRICT : CALM}
          slots={allSlots}
          soundsEnabled
        >
          <LessonPlayerShell />
        </LessonPlayerProvider>
      </SpeechPlayerProvider>
    </VisitChoicesProvider>
  );
}
