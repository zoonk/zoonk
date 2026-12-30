"use client";

import { type getPictureAsk } from "@zoonk/core/brands/attachments/picture-ask";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button } from "@zoonk/ui/components/button";
import { FileButton } from "@zoonk/ui/components/file-button";
import { safeAsync } from "@zoonk/utils/error";
import { CheckIcon, ImageIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState, useTransition } from "react";
import { isClip, sendPicture } from "./send-picture";

type Asked = Extract<Awaited<ReturnType<typeof getPictureAsk>>, { status: "ready" }>["pictures"];

const TYPES = "image/jpeg,image/png,image/webp,video/mp4,video/webm";

type Picked = { file: File; url: string };
type Shown = { isMoving: boolean; url: string };

function usePictureProblem() {
  const t = useExtracted();

  const problems: Partial<Record<string, string>> = {
    clipTooLong: t("Keep the clip to 10 seconds and 8 MB."),
    clipUnreadable: t("We couldn’t open that clip. Try an MP4."),
    limited: t("Your company sent many pictures today. Try again tomorrow."),
    tooSmall: t("That picture is too small to look sharp. Choose a larger one."),
    unreadable: t("We couldn’t open that picture. Try a PNG or JPEG."),
  };

  return (status: string) => problems[status] ?? t("That didn’t work. Try again.");
}

function Preview({ shown }: { shown: Shown | null }) {
  if (!shown) {
    return (
      <span className="text-muted-foreground grid size-24 shrink-0 place-items-center rounded-xl border border-dashed">
        <ImageIcon aria-hidden="true" className="size-6" />
      </span>
    );
  }

  const look = "size-24 shrink-0 rounded-xl border object-cover object-top";

  return shown.isMoving ? (
    <video autoPlay className={look} loop muted playsInline src={shown.url} />
  ) : (
    // oxlint-disable-next-line nextjs/no-img-element -- A file from this device, or one only the team can open.
    <img alt="" className={look} src={shown.url} />
  );
}

function AskedPicture({
  asked: { attachment, shows },
  disabled,
  onPick,
  picked,
  problem,
}: {
  asked: Asked[number];
  disabled: boolean;
  onPick: (file: File) => void;
  picked: Picked | undefined;
  problem: string | undefined;
}) {
  const t = useExtracted();

  const kept = attachment && {
    isMoving: attachment.clip !== null,
    url: attachment.clip?.url ?? attachment.url,
  };

  return (
    <li className="flex gap-4 py-5 first:pt-0">
      <Preview
        shown={kept ?? (picked ? { isMoving: isClip(picked.file), url: picked.url } : null)}
      />
      <div className="flex min-w-0 flex-col items-start gap-3">
        <p className="wrap-anywhere">{shows}</p>
        {attachment ? (
          <p className="text-muted-foreground flex items-center gap-1.5 text-sm">
            <CheckIcon aria-hidden="true" className="text-success size-4" />
            {t({ description: "Beside a picture their AI already has.", message: "Sent" })}
          </p>
        ) : (
          <FileButton
            accept={TYPES}
            aria-label={
              picked
                ? t("Change the picture for “{shows}”", { shows })
                : t("Choose the picture for “{shows}”", { shows })
            }
            disabled={disabled}
            onChange={(event) => {
              const [file] = event.target.files ?? [];
              event.target.value = "";

              if (file) {
                onPick(file);
              }
            }}
          >
            {picked ? t("Change") : t("Choose")}
          </FileButton>
        )}
        {problem && (
          <p className="text-destructive text-sm" role="alert">
            {problem}
          </p>
        )}
      </div>
    </li>
  );
}

/**
 * What someone's AI asked them for. They see each picture beside what it has to show before any is
 * sent, since a sent one never changes.
 */
export function AskedPictures({ pictures }: { pictures: Asked }) {
  const t = useExtracted();
  const say = usePictureProblem();
  const [picked, setPicked] = useState<Partial<Record<string, Picked>>>({});
  const [problems, setProblems] = useState<Partial<Record<string, string>>>({});
  const [sending, startTransition] = useTransition();

  const missing = pictures.filter(({ attachment }) => attachment === null);

  const waiting = missing.flatMap(({ id }) => {
    const file = picked[id]?.file;
    return file ? [{ file, id }] : [];
  });

  function pick(id: string, file: File) {
    const old = picked[id];

    if (old) {
      URL.revokeObjectURL(old.url);
    }

    setPicked({ ...picked, [id]: { file, url: URL.createObjectURL(file) } });
    setProblems({ ...problems, [id]: undefined });
  }

  /** Each on its own, so one that can't be used keeps none of the others back. */
  async function sendOne({ file, id }: { file: File; id: string }) {
    const { data: answer } = await safeAsync(() => sendPicture({ file, id }));
    const status = answer?.status ?? "failed";
    return status === "added" ? {} : { [id]: say(status) };
  }

  function send() {
    startTransition(async () => {
      const { data } = await safeAsync(() => Promise.all(waiting.map((one) => sendOne(one))));
      setProblems(Object.fromEntries((data ?? []).flatMap((one) => Object.entries(one))));
    });
  }

  return (
    <>
      <ul className="flex flex-col divide-y">
        {pictures.map((asked) => (
          <AskedPicture
            asked={asked}
            disabled={sending}
            key={asked.id}
            onPick={(file) => pick(asked.id, file)}
            picked={picked[asked.id]}
            problem={problems[asked.id]}
          />
        ))}
      </ul>
      {missing.length === 0 ? (
        <p role="status">{t("Your AI has them all. Tell it you’re done.")}</p>
      ) : (
        <BottomBar>
          <BottomBarActions>
            <Button busy={sending} disabled={waiting.length === 0} onClick={send} size="xl">
              {t("{count, plural, =0 {Send} one {Send # picture} other {Send # pictures}}", {
                count: waiting.length,
              })}
            </Button>
          </BottomBarActions>
        </BottomBar>
      )}
    </>
  );
}
