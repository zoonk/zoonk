"use client";

import { type LanguageConversationView } from "@zoonk/core/language/conversations/conversation-contract";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@zoonk/ui/components/alert-dialog";
import { Button } from "@zoonk/ui/components/button";
import { MicIcon, MicOffIcon, PhoneOffIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { CallAnnouncer, CallTurn } from "../language/conversation/call-control";
import { type LiveCall } from "../language/conversation/use-live-call";

const SECONDS_PER_MINUTE = 60;

/** With less than this left, ending is what the call does next anyway. */
const NEARLY_OVER_SECONDS = 10;

export function talkSecondsLeft(call: LiveCall, conversation: LanguageConversationView) {
  return Math.max(0, conversation.minutes * SECONDS_PER_MINUTE - call.elapsedSeconds);
}

function EndTalk({ left, onEnd }: { left: number; onEnd: () => void }) {
  const t = useExtracted();
  const [asking, setAsking] = useState(false);
  const label = t("End");

  return (
    <>
      <Button
        icon={<PhoneOffIcon aria-hidden="true" />}
        onClick={() => (left > NEARLY_OVER_SECONDS ? setAsking(true) : onEnd())}
        size="xl"
        variant="outline"
      >
        {label}
      </Button>
      <AlertDialog onOpenChange={setAsking} open={asking}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t({
                description: "Asked before somebody ends the call in a speaking test early.",
                message: "End the call now?",
              })}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {t({
                description: "Under “End the call now?”, in a speaking test.",
                message: "You can’t call again, and there’s still time to talk.",
              })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>
              {t({
                description: "Stays in the call of a speaking test. A button.",
                message: "Keep talking",
              })}
            </AlertDialogCancel>
            <AlertDialogAction onClick={onEnd}>{label}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

export function SkillTestLiveFooter({
  call,
  conversation,
  onEnd,
}: {
  call: LiveCall;
  conversation: LanguageConversationView;
  onEnd: () => void;
}) {
  const t = useExtracted();

  return (
    <div className="flex w-full items-center gap-3">
      <CallAnnouncer call={call} ended={false} grading name={conversation.character.name} />
      <CallTurn
        call={call}
        canType={false}
        className="min-w-0 flex-1 [&>span]:size-11 [&>span>svg]:size-5"
        conversation={conversation}
      />
      <Button
        aria-label={t("Mute")}
        aria-pressed={call.muted}
        className="size-11"
        disabled={call.phase !== "live"}
        onClick={call.toggleMute}
        size="icon"
        variant={call.muted ? "default" : "outline"}
      >
        {call.muted ? <MicOffIcon aria-hidden="true" /> : <MicIcon aria-hidden="true" />}
      </Button>
      <EndTalk left={talkSecondsLeft(call, conversation)} onEnd={onEnd} />
    </div>
  );
}
