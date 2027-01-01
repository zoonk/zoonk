"use client";

import { type MessageAddress, hearSpoken, sendAnswerFile } from "@/lib/message-requests";
import { type StoredFile } from "@zoonk/core/schools/messages/message-files";
import { formatClock } from "@zoonk/learn/_utils/clock";
import { useCanRecord, useVoiceRecorder } from "@zoonk/learn/speech/use-voice-recorder";
import { Button } from "@zoonk/ui/components/button";
import { SendIcon } from "@zoonk/ui/components/send-icon";
import { Textarea } from "@zoonk/ui/components/textarea";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { getTextDirection } from "@zoonk/utils/text-direction";
import { MicIcon, SquareIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState, useTransition } from "react";

const MAX_WORDS = 2000;
const LONGEST_VOICE_MS = 90_000;

export type Said = { choice: string | null; voice: StoredFile | null; words: string | null };

/**
 * More than a tap says, written or spoken. A spoken one comes back as words and as the answer it sounded like,
 * for the person to look at first. When nobody could write it down, the school hears it.
 */
export function SayMore({
  address,
  busy,
  choices,
  language,
  onSend,
  placeholder,
}: {
  address: MessageAddress;
  busy: boolean;
  choices: readonly { key: string; label: string }[];
  language: string;
  onSend: (said: Said) => void;
  placeholder: string;
}) {
  const t = useExtracted();
  const canRecord = useCanRecord();
  const [words, setWords] = useState("");
  const [heard, setHeard] = useState<Pick<Said, "choice" | "voice"> | null>(null);
  const [isHearing, startHearing] = useTransition();

  const { elapsedMs, start, status, stop } = useVoiceRecorder({
    maxMs: LONGEST_VOICE_MS,
    onRecorded: ({ audio }) =>
      startHearing(async () => {
        const file = new File([audio], "voice", { type: audio.type || "audio/webm" });

        const { data } = await safeAsync(() =>
          Promise.all([sendAnswerFile(address, file), hearSpoken(address, file)]),
        );

        const [stored, spoken] = data ?? [];

        const voice = stored?.status === "ready" ? stored.file : null;
        const said = spoken?.status === "ready" ? spoken.data : null;

        if (!voice && !said?.words) {
          showErrorToast(t("That didn’t get through. Try again."));
          return;
        }

        setWords(said?.words ?? "");
        setHeard({ choice: said?.choice ?? null, voice });
      }),
  });

  const isRecording = status === "recording";
  const meant = choices.find(({ key }) => key === heard?.choice);
  const canSend = words.trim() !== "" || heard?.voice !== undefined;

  const record = async () => {
    if (isRecording) {
      stop();
      return;
    }

    const result = await start();

    if (result && result !== "recording") {
      showErrorToast(t("The microphone is off for this page"));
    }
  };

  const send = () => {
    onSend({
      choice: heard?.choice ?? null,
      voice: heard?.voice ?? null,
      words: words.trim() || null,
    });

    setWords("");
    setHeard(null);
  };

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        send();
      }}
    >
      {meant && (
        <p
          className="ring-border self-start rounded-full px-4 py-2 text-base font-medium ring-1 ring-inset"
          lang={language}
        >
          {meant.label}
        </p>
      )}
      <div className="flex items-end gap-2">
        <Textarea
          aria-label={placeholder}
          className="max-h-60 min-h-14 flex-1 rounded-2xl px-4 py-3 text-base"
          dir={getTextDirection(language)}
          disabled={isRecording || isHearing}
          lang={language}
          maxLength={MAX_WORDS}
          onChange={(event) => setWords(event.target.value)}
          placeholder={placeholder}
          rows={1}
          value={words}
        />
        {canSend ? (
          <Button
            aria-label={t("Send")}
            busy={busy}
            className="size-14 shrink-0 rounded-full"
            size="icon-lg"
            type="submit"
          >
            <SendIcon />
          </Button>
        ) : (
          canRecord && (
            <Button
              aria-label={
                isRecording
                  ? t({
                      description: "[voice] Ends a recording of somebody's voice.",
                      message: "Stop recording",
                    })
                  : t("Answer by voice")
              }
              aria-pressed={isRecording}
              busy={isHearing || status === "acquiring"}
              className="h-14 min-w-14 shrink-0 gap-2 rounded-full px-4"
              onClick={record}
              type="button"
              variant={isRecording ? "default" : "outline"}
            >
              {isRecording ? (
                <>
                  <SquareIcon aria-hidden="true" className="fill-current" />
                  <span aria-hidden="true" className="font-mono text-sm tabular-nums">
                    {formatClock(elapsedMs)}
                  </span>
                </>
              ) : (
                <MicIcon aria-hidden="true" className="size-6!" />
              )}
            </Button>
          )
        )}
      </div>
    </form>
  );
}
