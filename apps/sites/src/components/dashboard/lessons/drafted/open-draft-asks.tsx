"use client";

import { dropDraftAskAction } from "@/lib/dashboard/draft-ask-actions";
import { type DraftAsk } from "@zoonk/core/brands/draft-asks/contract";
import { usePoll } from "@zoonk/learn/_utils/use-poll";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { noteAppWrite } from "@zoonk/learner-web/lib/http/app-write-ledger";
import { Button } from "@zoonk/ui/components/button";
import { FileButton } from "@zoonk/ui/components/file-button";
import { Spinner } from "@zoonk/ui/components/spinner";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { XIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { DraftingProblemLine } from "./drafting-problem";
import { DraftingWait } from "./drafting-wait";
import { useDrafting } from "./use-drafting";

/** How far apart two readings of one video's length can be. */
const SAME_SECONDS = 1.5;
const CHECK_MS = 5000;

function readSeconds(file: File): Promise<number> {
  return new Promise((resolve) => {
    const video = document.createElement("video");
    const url = URL.createObjectURL(file);

    const done = (seconds: number) => {
      URL.revokeObjectURL(url);
      resolve(seconds);
    };

    video.preload = "metadata";
    video.addEventListener("loadedmetadata", () => done(video.duration), { once: true });
    video.addEventListener("error", () => done(Number.NaN), { once: true });
    video.src = url;
  });
}

function WaitingRecording({ ask }: { ask: DraftAsk }) {
  const t = useExtracted();
  const router = useRouter();
  const { cutAgain, state, stills } = useDrafting();
  const [isOther, setIsOther] = useState(false);

  async function take(file: File) {
    const seconds = await readSeconds(file);

    // One this browser recorded doesn't say how long it is, so it's trusted.
    const isSame =
      !Number.isFinite(seconds) ||
      ask.seconds === null ||
      Math.abs(seconds - ask.seconds) <= SAME_SECONDS;

    setIsOther(!isSame);

    if (isSame) {
      cutAgain(ask, file);
    }
  }

  async function drop() {
    const { data } = await safeAsync(() => noteAppWrite(dropDraftAskAction(ask.id)));

    if (data?.status === "dropped") {
      router.refresh();
    } else {
      showErrorToast(t("That didn’t work. Try again."));
    }
  }

  if (state.phase !== "idle" && state.phase !== "failed") {
    return <DraftingWait state={state} stills={stills} />;
  }

  return (
    <div className="flex flex-col gap-2 rounded-xl border p-4">
      <div className="flex items-start justify-between gap-3">
        <p className="text-base font-medium">
          {t({
            description:
              "Above a button to choose a video again: our AI found the steps in it, and only that person's device has the pictures. {title} is a lesson's name.",
            message: "“{title}” needs its video again",
            values: { title: ask.title },
          })}
        </p>
        <Button
          aria-label={t({
            description: "Gives up on a draft that waits for its video.",
            message: "Give up on this draft",
          })}
          className="shrink-0"
          edge="end"
          onClick={() => void drop()}
          size="icon"
          variant="ghost"
        >
          <XIcon aria-hidden="true" />
        </Button>
      </div>
      <FileButton
        accept="video/*"
        className="self-start"
        onChange={(event) => {
          const [file] = event.target.files ?? [];

          if (file) {
            void take(file);
          }

          event.target.value = "";
        }}
      >
        {t("Choose the video")}
      </FileButton>
      {isOther && (
        <p className="text-destructive text-sm">
          {t("That’s another video. Choose the one you filmed.")}
        </p>
      )}
      {state.phase === "failed" && <DraftingProblemLine from="recording" problem={state.problem} />}
    </div>
  );
}

/** One our AI is still on. The page draws again until it's a draft in the list. */
function BeingDrafted({ asks }: { asks: readonly DraftAsk[] }) {
  const t = useExtracted();
  const router = useRouter();

  usePoll({ active: true, intervalMs: CHECK_MS, onPoll: () => router.refresh(), startNow: false });

  return (
    <ul className="flex flex-col gap-3">
      {asks.map(({ id, title }) => (
        <li className="flex items-center gap-3" key={id}>
          <Spinner aria-hidden="true" className="size-4 shrink-0" />
          <span className="text-sm">
            {title
              ? t({
                  description: "While our AI makes the draft of a lesson. {title} is its name.",
                  message: "Drafting “{title}”",
                  values: { title },
                })
              : t({
                  description: "While our AI makes the draft of a lesson nobody named yet.",
                  message: "Drafting a lesson",
                })}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Drafts whose page was closed before they were done: still being read, or without their pictures. */
export function OpenDraftAsks({ asks }: { asks: readonly DraftAsk[] }) {
  const reading = asks.filter(({ state }) => state === "reading");
  const waiting = asks.filter(({ state }) => state === "cutting");

  return (
    <>
      {reading.length > 0 && <BeingDrafted asks={reading} />}
      {waiting.map((ask) => (
        <WaitingRecording ask={ask} key={ask.id} />
      ))}
    </>
  );
}
