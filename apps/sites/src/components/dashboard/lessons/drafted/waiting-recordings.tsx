"use client";

import { dropDraftAskAction } from "@/lib/dashboard/draft-ask-actions";
import { type DraftAsk } from "@zoonk/core/brands/draft-asks/contract";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { noteAppWrite } from "@zoonk/learner-web/lib/http/app-write-ledger";
import { Button } from "@zoonk/ui/components/button";
import { FileButton } from "@zoonk/ui/components/file-button";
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
              "Above a button to choose a video again: our AI already found the steps in it, and only that person's device has the video.",
            message: "The steps are ready. Their pictures are in your video.",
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
        {t("Choose the same video")}
      </FileButton>
      {isOther && (
        <p className="text-destructive text-sm">
          {t("That’s another video. Choose the one you sent.")}
        </p>
      )}
      {state.phase === "failed" && <DraftingProblemLine from="recording" problem={state.problem} />}
    </div>
  );
}

/** Drafts whose page was closed before their pictures were taken, which only the video has. */
export function WaitingRecordings({ asks }: { asks: readonly DraftAsk[] }) {
  const waiting = asks.filter(({ state }) => state === "cutting");

  return waiting.length === 0
    ? null
    : waiting.map((ask) => <WaitingRecording ask={ask} key={ask.id} />);
}
