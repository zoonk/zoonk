"use client";

import { type SpeakingMockExam } from "@zoonk/core/language/conversations/conversation-contract";
import { Button } from "@zoonk/ui/components/button";
import { PhoneOffIcon, PlayIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { KindDot } from "../../_components/kind-tile";
import {
  NoticeCard,
  NoticeCardContent,
  NoticeCardDescription,
  NoticeCardTitle,
} from "../../_components/notice-card";
import { WritingWait } from "../../generation/writing-wait";
import { CallStartNote } from "../conversation/call-limit-message";
import { useSpeakingMockTitle } from "../conversation/conversation-labels";
import { type CallStartOutcome, useCallStart } from "../conversation/use-call-start";

function useSpeakingMockDescription() {
  const t = useExtracted();

  const descriptions: Record<SpeakingMockExam, string> = {
    ielts: t(
      "A short speaking test with an examiner. After it, an estimated band for each criterion.",
    ),
    toefl: t(
      "Repeat sentences, then a short interview with an examiner. After it, an estimated band from 1 to 6 for each criterion.",
    ),
  };

  return (exam: SpeakingMockExam) => descriptions[exam];
}

export function SpeakingMockCard({
  barHasMainAction,
  exam,
  onStart,
  paused,
}: {
  barHasMainAction?: boolean;
  exam: SpeakingMockExam;
  onStart: () => Promise<CallStartOutcome>;
  paused: boolean;
}) {
  const t = useExtracted();
  const title = useSpeakingMockTitle();
  const description = useSpeakingMockDescription();
  const call = useCallStart({ onStart });

  return (
    <section aria-labelledby="language-speaking-mock" className="flex flex-col gap-3">
      <div className="flex items-baseline gap-3">
        <KindDot className="-translate-y-px" kind="conversation" />
        <div className="flex min-w-0 flex-col gap-0.5">
          <h2 className="text-reading font-medium" id="language-speaking-mock">
            {title(exam)}
          </h2>
          <p className="text-muted-foreground text-compact">{description(exam)}</p>
        </div>
      </div>

      {(paused || call.paused) && (
        <NoticeCard>
          <PhoneOffIcon aria-hidden="true" />
          <NoticeCardContent>
            <NoticeCardTitle>{t("Calls are paused")}</NoticeCardTitle>
            <NoticeCardDescription>
              {t({
                description:
                  'Under the title "Calls are paused": the pause applies to every learner, not only this one.',
                message: "It's the same for everyone right now. Try again later.",
              })}
            </NoticeCardDescription>
          </NoticeCardContent>
        </NoticeCard>
      )}

      {!paused &&
        (call.writing ? (
          <WritingWait
            barHasMainAction={barHasMainAction}
            className="pt-2"
            hint={t("Your mock opens as soon as it's ready.")}
            kind="speakingMock"
            writing={call.writing}
          />
        ) : (
          <>
            <Button
              busy={call.isStarting}
              className="self-start"
              icon={<PlayIcon aria-hidden="true" />}
              onClick={call.start}
              size="lg"
              variant="outline"
            >
              {t({
                description: "[start-button] Button that starts a learning activity.",
                message: "Start",
              })}
            </Button>

            <CallStartNote
              call={call}
              failed={t("The mock didn't start. Try again in a moment.")}
            />
          </>
        ))}
    </section>
  );
}
