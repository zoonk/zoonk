"use client";

import { Button } from "@zoonk/ui/components/button";
import { CheckIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useRef, useState } from "react";
import { SteadyLabel } from "../_components/steady-label";
import { findNextBarControl, useFocusOnRemovedControl } from "../_components/suggestion-focus";
import { VerdictBarHeader, VerdictBarVerdict } from "../_components/verdict-bar";
import { VerdictBarAction } from "../_components/verdict-bar-action";

/**
 * `counted`: the take had already counted (another device, or the run moved on), or it can't be
 * disputed, so it stays as graded. `failed`: the request didn't get through.
 */
export type SpokenDisputeOutcome =
  | { recording: "notWanted" | "wanted"; status: "disputed" }
  | { status: "counted" }
  | { status: "failed" };

/** `notWanted`: the server won't keep it after all, so the ask goes without a word. */
export type SpokenRecordingOutcome = "failed" | "notWanted" | "stored";

/** A host's requests for a wrong spoken verdict; without them, no verdict offers "I said it right". */
export type SpokenTakeRequests = {
  dispute: (takeId: string) => Promise<SpokenDisputeOutcome>;
  sendRecording: (input: { audio: Blob; takeId: string }) => Promise<SpokenRecordingOutcome>;
};

/**
 * A wrong take the learner can say they said right, from its grade until its verdict is dismissed.
 * `audio` is the take itself, kept that long so they can send it once it's disputed: null once the
 * verdict is gone. `recording` is whether the server wants it. `failed`: the last "I said it
 * right" didn't get through, so it's offered again. `counted`: the take had already counted, so it
 * isn't. The bar's note says either (`useSpokenDisputeNote`) until the verdict is dismissed.
 */
export type SpokenDispute = { audio: Blob | null; takeId: string } & (
  | { status: "counted" | "failed" | "open" | "sending" }
  | { recording: "notWanted" | "wanted"; status: "disputed" }
);

/** A grade's `disputeId` is set only on a wrong take the server holds open for a dispute. */
export function openSpokenDispute({
  audio,
  disputeId,
}: {
  audio: Blob | null;
  disputeId: string | null | undefined;
}): SpokenDispute | null {
  return disputeId ? { audio, status: "open", takeId: disputeId } : null;
}

export type DisputedTake = Extract<SpokenDispute, { status: "disputed" }>;

export function isDisputed(dispute: SpokenDispute | null | undefined): dispute is DisputedTake {
  return dispute?.status === "disputed";
}

/**
 * What dismissing the verdict leaves of its dispute: the take's audio goes with it, and so does
 * what the bar's note said about the last tap.
 */
export function dismissDispute(dispute: SpokenDispute | null | undefined): SpokenDispute | null {
  if (!dispute || dispute.status === "counted") {
    return null;
  }

  return dispute.status === "failed"
    ? { audio: null, status: "open", takeId: dispute.takeId }
    : { ...dispute, audio: null };
}

/**
 * Sends "I said it right" once and reports each change: `sending` at once, then the server's
 * answer. A take it already counted keeps its verdict and loses the action; a request that didn't
 * get through gives the action back. The bar's note says which.
 */
export async function disputeSpokenTake({
  dispute,
  request,
  update,
}: {
  dispute: SpokenDispute;
  request: SpokenTakeRequests["dispute"];
  update: (next: SpokenDispute | null) => void;
}): Promise<void> {
  if (dispute.status !== "open" && dispute.status !== "failed") {
    return;
  }

  const { audio, takeId } = dispute;
  update({ audio, status: "sending", takeId });

  const outcome = await request(takeId).catch((): SpokenDisputeOutcome => ({ status: "failed" }));

  if (outcome.status === "disputed") {
    update({ audio, recording: outcome.recording, status: "disputed", takeId });
  } else if (outcome.status === "counted") {
    update({ audio: null, status: "counted", takeId });
  } else {
    update({ audio, status: "failed", takeId });
  }
}

/**
 * Sends a screen's disputes and keeps those still on their way, so the screen's end waits for them
 * (`settled`): a finish counts every take that's still open.
 */
export function useSpokenDisputes() {
  const pending = useRef(new Set<Promise<void>>());

  return {
    send: (input: Parameters<typeof disputeSpokenTake>[0]) => {
      const sent = disputeSpokenTake(input);
      pending.current.add(sent);
      void sent.finally(() => pending.current.delete(sent));
    },
    settled: () => Promise.allSettled(pending.current),
  };
}

/** "I said it right", at the end of a wrong spoken verdict's line while the take can be disputed. */
export function SpokenDisputeAction({
  dispute,
  onDispute,
}: {
  dispute: SpokenDispute | null | undefined;
  onDispute: () => void;
}) {
  const t = useExtracted();

  if (dispute?.status !== "open" && dispute?.status !== "sending" && dispute?.status !== "failed") {
    return null;
  }

  return (
    <VerdictBarAction busy={dispute.status === "sending"} onClick={onDispute}>
      {t({
        description:
          "Under a verdict that the learner's spoken answer was wrong: tapped when they believe they said it correctly, so it doesn't count against them.",
        message: "I said it right",
      })}
    </VerdictBarAction>
  );
}

/**
 * The bar's `note` after "I said it right" couldn't be done: the request didn't get through, or the
 * take had already counted. Null while there's nothing to say, so the bar draws no note.
 */
export function useSpokenDisputeNote(dispute: SpokenDispute | null | undefined): React.ReactNode {
  const t = useExtracted();

  if (dispute?.status === "failed") {
    return (
      <p className="text-destructive-text">{t("That didn't go through. Try again in a moment.")}</p>
    );
  }

  if (dispute?.status === "counted") {
    return (
      <p className="text-muted-foreground">
        {t({
          description:
            "After the learner tapped “I said it right” on a spoken answer that had already been recorded, so it still counts as it was checked.",
          message: "This answer already counted.",
        })}
      </p>
    );
  }

  return null;
}

type RecordingSend = "failed" | "idle" | "notWanted" | "sending" | "sent";

/** The ask's row while the take can still be sent: the line and its button. */
function AskRow({ onSend, send }: { onSend: () => void; send: RecordingSend }) {
  const t = useExtracted();

  return (
    <div className="mt-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
      <p className="min-w-0 flex-[1_1_8em] text-base leading-6">
        {t({
          description:
            "After the learner said their spoken answer was right, beside the button that sends their recording. “Check speech” is how we judge a spoken answer.",
          message: "Our team can listen to this recording and fix how we check speech.",
        })}
      </p>

      <Button busy={send === "sending"} className="shrink-0" onClick={onSend} variant="outline">
        <SteadyLabel
          labels={[
            t({
              description:
                "Button that sends the recording of the learner's spoken answer to our team.",
              message: "Send recording",
            }),
            t({
              description: "Button after sending the learner's recording to our team failed.",
              message: "Try again",
            }),
          ]}
          shown={send === "failed" ? 1 : 0}
        />
      </Button>
    </div>
  );
}

function RecordingSent() {
  const t = useExtracted();

  return (
    <p className="text-muted-foreground mt-3 flex items-center gap-2 text-base leading-6">
      <CheckIcon aria-hidden="true" className="size-4 shrink-0" />
      {t({
        description: "After the learner sent the recording of their spoken answer to our team.",
        message: "Recording sent",
      })}
    </p>
  );
}

/**
 * The one line under "Not counted": the ask to send that take, then that it was sent. Where the
 * row is too narrow for both, the button goes under the ask. Once the button leaves, focus goes to
 * the screen's main action and the bar's live region reads what replaced it.
 */
function RecordingAsk({
  dispute,
  sendRecording,
}: {
  dispute: DisputedTake;
  sendRecording: SpokenTakeRequests["sendRecording"] | undefined;
}) {
  const [send, setSend] = useState<RecordingSend>("idle");
  const ask = useRef<HTMLDivElement>(null);
  const { audio, takeId } = dispute;

  useFocusOnRemovedControl(ask, (removed) =>
    findNextBarControl(ask.current?.closest("[data-slot=verdict-bar]") ?? null, removed),
  );

  const asks = dispute.recording === "wanted" && audio !== null && sendRecording !== undefined;

  const press = async () => {
    if (!audio || !sendRecording) {
      return;
    }

    setSend("sending");

    const outcome = await sendRecording({ audio, takeId }).catch(
      (): SpokenRecordingOutcome => "failed",
    );

    setSend(outcome === "stored" ? "sent" : outcome);
  };

  return (
    <div className="contents" ref={ask}>
      {send === "sent" && <RecordingSent />}
      {asks && send !== "sent" && send !== "notWanted" && (
        <AskRow onSend={() => void press()} send={send} />
      )}
    </div>
  );
}

/**
 * A disputed verdict's lines inside its `VerdictBar` (the neutral tone): "Not counted", and the
 * ask to send that take while the server wants it and the take is still here (`dispute`; null for
 * a take a run restored). Continue declines.
 *
 * "Not counted" takes focus when the learner's "I said it right" leaves the bar, so it's read once:
 * its line is kept out of the bar's live region, which still reads the ask and what follows it.
 */
export function SpokenDisputedLines({
  dispute,
  sendRecording,
}: {
  dispute: DisputedTake | null;
  sendRecording: SpokenTakeRequests["sendRecording"] | undefined;
}) {
  return (
    <>
      <VerdictBarHeader aria-live="off">
        <VerdictBarVerdict tabIndex={-1} verdict="notCounted" />
      </VerdictBarHeader>

      {dispute && <RecordingAsk dispute={dispute} sendRecording={sendRecording} />}
    </>
  );
}
