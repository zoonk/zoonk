"use client";

import { MAX_ADDRESS, type ScreenOf } from "@zoonk/core/brands/lesson-drafts/draft-contract";
import { Button } from "@zoonk/ui/components/button";
import { FieldError } from "@zoonk/ui/components/field";
import { canEnd, readVideoAddress, toPlayerAddress } from "@zoonk/utils/video-address";
import { PlayIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { TextField } from "../changes/text-field";
import { ScreenDrawer } from "./screen-drawer";
import { type Tell } from "./use-problems";
import { formatMoment, readMoment } from "./video-moment";

type ScreenVideo = ScreenOf<"picture">["video"];

const MAX_MOMENT = 8;

/** The company's own video of what a screen shows, which plays over its picture. */
export function VideoDrawer({
  onClose,
  onSave,
  video,
}: {
  onClose: () => void;
  onSave: (video: ScreenVideo) => void;
  video: ScreenVideo;
}) {
  const t = useExtracted();
  const saved = video && readVideoAddress(video.url);
  const [address, setAddress] = useState(video?.url ?? "");
  const [from, setFrom] = useState(formatMoment(saved?.start ?? null));
  const [to, setTo] = useState(formatMoment(saved?.end ?? null));
  const [isAsked, setIsAsked] = useState(false);
  const found = readVideoAddress(address.trim());
  const hasEnd = !found || canEnd(found);

  function close(next: ScreenVideo) {
    onSave(next);
    onClose();
  }

  function save() {
    if (!found) {
      setIsAsked(true);
      return;
    }

    const start = readMoment(from);
    const end = readMoment(to);

    close({
      url: toPlayerAddress({
        ...found,
        end: end !== null && end > (start ?? 0) ? end : null,
        start,
      }),
    });
  }

  return (
    <ScreenDrawer
      onClose={onClose}
      onSave={save}
      onTakeOut={video ? () => close(null) : undefined}
      title={t({
        description: "A video that plays over the picture of a lesson's screen.",
        message: "Video",
      })}
    >
      <TextField
        isAddress
        label={t({ description: "Over the field for a video's address.", message: "Address" })}
        maxLength={MAX_ADDRESS}
        onChange={(value) => {
          const { end, start } = readVideoAddress(value.trim()) ?? {};
          setAddress(value);
          setFrom(formatMoment(start ?? null) || from);
          setTo(formatMoment(end ?? null) || to);
        }}
        placeholder="https://youtu.be/…"
        problem={
          isAsked && !found
            ? t("Paste the address of a video on YouTube, Vimeo, Wistia, Loom or Mux.")
            : undefined
        }
        value={address}
      />
      <div className="grid grid-cols-2 gap-3">
        <TextField
          label={t({
            description:
              "[video-moment] The moment of a video where the part a lesson plays starts.",
            id: "videoStartsAt",
            message: "Starts at",
          })}
          maxLength={MAX_MOMENT}
          onChange={setFrom}
          placeholder="0:00"
          value={from}
        />
        {hasEnd && (
          <TextField
            label={t({
              description:
                "[video-moment] The moment of a video where the part a lesson plays ends.",
              id: "videoEndsAt",
              message: "Ends at",
            })}
            maxLength={MAX_MOMENT}
            onChange={setTo}
            placeholder={t({
              description: "In the field for where a video stops: all the way to its end.",
              message: "The end",
            })}
            value={to}
          />
        )}
      </div>
    </ScreenDrawer>
  );
}

/** Says which part of the video plays, and a press changes it. */
export function VideoButton({
  onOpen,
  tell,
  video,
}: {
  onOpen: () => void;
  tell: Tell;
  video: NonNullable<ScreenVideo>;
}) {
  const t = useExtracted();
  const { end = null, start = null } = readVideoAddress(video.url) ?? {};
  const moments = [formatMoment(start), formatMoment(end)].filter(Boolean).join(" – ");
  const problem = tell("video");

  return (
    <div className="flex flex-col items-start gap-1.5">
      <Button aria-haspopup="dialog" onClick={onOpen} size="lg" variant="outline">
        <PlayIcon aria-hidden="true" data-icon="inline-start" />
        {moments ||
          t({
            description: "On a lesson's screen that plays a video from its start to its end.",
            message: "The whole video",
          })}
      </Button>
      {problem && <FieldError>{problem}</FieldError>}
    </div>
  );
}
