"use client";

import { attachPicture } from "@/lib/dashboard/attach-picture";
import { type getPictureAsk } from "@zoonk/core/brands/attachments/picture-ask";
import { ClipDrawer } from "@zoonk/editor/page-lesson/clip-drawer";
import { type CutClip } from "@zoonk/editor/page-lesson/cut-clip";
import { fileInputProps, useTakeFiles } from "@zoonk/editor/page-lesson/pick-picture";
import { PictureProblemNote } from "@zoonk/editor/page-lesson/picture-problem";
import { isVideo, readPicture } from "@zoonk/editor/page-lesson/read-picture";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button } from "@zoonk/ui/components/button";
import { FileButton } from "@zoonk/ui/components/file-button";
import { safeAsync } from "@zoonk/utils/error";
import { CheckIcon, ImageIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState, useTransition } from "react";

type Asked = Extract<Awaited<ReturnType<typeof getPictureAsk>>, { status: "ready" }>["pictures"];

type Picked = { clip: CutClip["clip"] | null; still: File; url: string };
type Shown = { isMoving: boolean; url: string };
type Problem = React.ComponentProps<typeof PictureProblemNote>["problem"];

type ById<Value> = Partial<Record<string, Value>>;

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
  isSent,
  onAgain,
  onPick,
  picked,
  problem,
}: {
  asked: Asked[number];
  disabled: boolean;
  isSent: boolean;
  onAgain: () => void;
  onPick: (file: File) => void;
  picked: Picked | undefined;
  problem: Problem | undefined;
}) {
  const t = useExtracted();

  const take = useTakeFiles(([file]) => {
    if (file) {
      onPick(file);
    }
  });

  const kept = attachment && {
    isMoving: attachment.clip !== null,
    url: attachment.clip?.url ?? attachment.url,
  };

  return (
    <li className="flex gap-4 py-5 first:pt-0">
      <Preview
        shown={picked ? { isMoving: picked.clip !== null, url: picked.url } : (kept ?? null)}
      />
      <div className="flex min-w-0 flex-col items-start gap-3">
        <p className="wrap-anywhere">{shows}</p>
        {isSent ? (
          <p className="text-muted-foreground flex items-center gap-1.5 text-sm">
            <CheckIcon aria-hidden="true" className="text-success size-4" />
            {t({
              description: "[picture] Beside a picture their AI already has.",
              id: "pictureSent",
              message: "Sent",
            })}
          </p>
        ) : (
          <FileButton
            aria-label={
              picked
                ? t("Change the picture for “{shows}”", { shows })
                : t("Choose the picture for “{shows}”", { shows })
            }
            disabled={disabled}
            {...fileInputProps(take)}
          >
            {picked ? t("Change") : t("Choose")}
          </FileButton>
        )}
        {problem && !isSent && <PictureProblemNote onAgain={onAgain} problem={problem} />}
      </div>
    </li>
  );
}

async function sendOne({ clip, id, still }: Picked & { id: string }): Promise<Problem | null> {
  const { data: answer, error } = await safeAsync(async () => {
    const read = await readPicture(still);
    return read && attachPicture({ clip, id, still: read.file });
  });

  if (error) {
    return "failed";
  }

  const status = answer?.status ?? "unreadable";
  return status === "added" ? null : status;
}

/**
 * What someone's AI asked them for. They see each picture beside what it has to show before any is
 * sent, since a sent one never changes.
 */
export function AskedPictures({ pictures }: { pictures: Asked }) {
  const t = useExtracted();
  const [picked, setPicked] = useState<ById<Picked>>({});
  const [problems, setProblems] = useState<ById<Problem>>({});
  const [sent, setSent] = useState<ReadonlySet<string>>(new Set());
  const [video, setVideo] = useState<{ file: File; id: string } | null>(null);
  const [sending, startTransition] = useTransition();

  const missing = pictures.filter(({ attachment, id }) => attachment === null && !sent.has(id));

  const waiting = missing.flatMap(({ id }) => {
    const one = picked[id];
    return one ? [{ ...one, id }] : [];
  });

  function put(id: string, { clip, still }: Omit<Picked, "url">) {
    const old = picked[id];

    if (old) {
      URL.revokeObjectURL(old.url);
    }

    setPicked({ ...picked, [id]: { clip, still, url: URL.createObjectURL(clip?.file ?? still) } });
    setProblems({ ...problems, [id]: undefined });
  }

  /** Each on its own, so one that can't be used keeps none of the others back. */
  function send(ones: readonly (Picked & { id: string })[]) {
    startTransition(async () => {
      const { data } = await safeAsync(() =>
        Promise.all(ones.map(async (one) => ({ id: one.id, problem: await sendOne(one) }))),
      );

      const answers = data ?? [];

      setProblems((current) => ({
        ...current,
        ...Object.fromEntries(answers.map(({ id, problem }) => [id, problem ?? undefined])),
      }));

      setSent(
        (current) =>
          new Set([...current, ...answers.flatMap(({ id, problem }) => (problem ? [] : [id]))]),
      );
    });
  }

  return (
    <>
      <ul className="flex flex-col divide-y">
        {pictures.map((asked) => (
          <AskedPicture
            asked={asked}
            disabled={sending}
            isSent={asked.attachment !== null || sent.has(asked.id)}
            key={asked.id}
            onAgain={() => send(waiting.filter(({ id }) => id === asked.id))}
            onPick={(file) =>
              isVideo(file)
                ? setVideo({ file, id: asked.id })
                : put(asked.id, { clip: null, still: file })
            }
            picked={picked[asked.id]}
            problem={problems[asked.id]}
          />
        ))}
      </ul>
      {video && (
        <ClipDrawer
          file={video.file}
          onClose={() => setVideo(null)}
          onCut={({ clip, still }) => {
            put(video.id, { clip, still: still.file });
            setVideo(null);
          }}
        />
      )}
      {missing.length === 0 ? (
        <p role="status">{t("Your AI has them all. Tell it you’re done.")}</p>
      ) : (
        <BottomBar>
          <BottomBarActions>
            <Button
              busy={sending}
              disabled={waiting.length === 0}
              onClick={() => send(waiting)}
              size="xl"
            >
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
