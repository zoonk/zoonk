"use client";

import { type ScreenOf } from "@zoonk/core/brands/lesson-drafts/draft-contract";
import { type PictureArea } from "@zoonk/core/library/steps/contract/product-screen-schemas";
import { Button } from "@zoonk/ui/components/button";
import { Spinner } from "@zoonk/ui/components/spinner";
import { showErrorToast } from "@zoonk/ui/components/toast";
import {
  CheckIcon,
  CropIcon,
  PointerIcon,
  SquareDashedMousePointerIcon,
  XIcon,
} from "lucide-react";
import { useExtracted } from "next-intl";
import { useState, useTransition } from "react";
import { WHOLE, areaAround, isTooSmall, ringWithin, toFrame } from "./areas";
import { PicturePlace } from "./pick-picture";
import { PictureCanvas } from "./picture-canvas";
import { PictureProblemNote } from "./picture-problem";
import { PlaceField } from "./place-field";
import { type Theirs } from "./their-words";
import { type ClipCrop } from "./use-lesson-files";
import { type LessonPictures } from "./use-pictures";
import { type Tell } from "./use-problems";

const MIDDLE_RING = { height: 0.08, width: 0.3 };

type Change = Partial<Pick<ScreenOf<"picture">, "frame" | "place" | "ring">>;

const NEW_PLACE = { kind: "press", label: "", path: "", value: "" } as const;

function Tools({
  framing,
  onChange,
  onCrop,
  onFraming,
  rings,
  screen: { frame, ring },
}: {
  framing: PictureArea | null;
  onChange: (change: Change) => void;
  onCrop: (area: PictureArea) => Promise<void>;
  onFraming: (area: PictureArea | null) => void;
  rings: boolean;
  screen: ScreenOf<"picture">;
}) {
  const t = useExtracted();
  const [cropping, startCropping] = useTransition();
  const shown = frame ?? WHOLE;

  if (framing) {
    return (
      <>
        <Button
          aria-label={t("Cancel")}
          disabled={cropping}
          onClick={() => onFraming(null)}
          size="icon"
          variant="outline"
        >
          <XIcon aria-hidden="true" />
        </Button>
        <Button
          aria-label={t({
            description: "[button] Keeps the part of the picture someone picked.",
            message: "Done",
          })}
          busy={cropping}
          onClick={() => startCropping(() => onCrop(framing))}
          size="icon"
        >
          <CheckIcon aria-hidden="true" />
        </Button>
      </>
    );
  }

  return (
    <>
      {rings && (
        <Button
          aria-pressed={ring !== null}
          aria-label={t({
            description: "The ring someone draws on a screenshot around the button to press.",
            message: "Ring",
          })}
          className="aria-pressed:bg-muted"
          onClick={() =>
            onChange({
              ring: ring
                ? null
                : areaAround({
                    point: { x: shown.x + shown.width / 2, y: shown.y + shown.height / 2 },
                    size: {
                      height: MIDDLE_RING.height * shown.height,
                      width: MIDDLE_RING.width * shown.width,
                    },
                    within: shown,
                  }),
            })
          }
          size="icon"
          variant="outline"
        >
          <SquareDashedMousePointerIcon aria-hidden="true" />
        </Button>
      )}
      <Button
        aria-label={t({ description: "Shows only a part of a picture.", message: "Crop" })}
        onClick={() => onFraming(shown)}
        size="icon"
        variant="outline"
      >
        <CropIcon aria-hidden="true" />
      </Button>
    </>
  );
}

export function PictureScreen({
  onChange,
  onCropClip,
  onFiles,
  pictures,
  rings,
  screen,
  teaches,
  tell,
  theirsAt,
}: {
  onChange: (change: Change) => void;
  onCropClip: (crop: ClipCrop) => Promise<boolean>;
  onFiles: (files: File[]) => void;
  pictures: LessonPictures;
  rings: boolean;
  screen: ScreenOf<"picture">;
  teaches: boolean;
  tell: Tell;
  theirsAt: (field: string) => Theirs;
}) {
  const t = useExtracted();
  const [framing, setFraming] = useState<PictureArea | null>(null);
  const { isSending, picture, problem: refused } = pictures.at(screen.id, screen.pictureId);
  const problem = tell("picture");

  if (!picture) {
    return (
      <div className="flex flex-col gap-3">
        {isSending && (
          <div className="bg-muted/40 flex min-h-52 items-center justify-center rounded-xl border">
            <Spinner aria-hidden="true" />
          </div>
        )}
        {!isSending && screen.place && (
          <PlaceField
            onChange={(place) => onChange({ place })}
            onFiles={onFiles}
            place={screen.place}
            tell={tell}
            theirsAt={theirsAt}
          />
        )}
        {!isSending && !screen.place && (
          <>
            <PicturePlace onFiles={onFiles} title={t("Add a photo, screenshot or clip")} />
            <Button
              className="self-center"
              onClick={() => onChange({ place: NEW_PLACE })}
              variant="ghost"
            >
              <PointerIcon aria-hidden="true" data-icon="inline-start" />
              {t({
                description:
                  "Under the place for a screenshot in a lesson. Draws the button or the field people look for, from its name.",
                message: "No picture? Draw it from its name",
              })}
            </Button>
          </>
        )}
        {refused && (
          <PictureProblemNote onAgain={() => pictures.sendAgain(screen.id)} problem={refused} />
        )}
        {problem && !refused && (
          <p className="text-destructive-text text-sm" role="alert">
            {problem}
          </p>
        )}
      </div>
    );
  }

  /** A picture is cut once it's published, so until then it can be framed again. */
  async function crop(area: PictureArea) {
    const frame = toFrame(area);
    const ring = screen.ring && ringWithin({ frame: area, ring: screen.ring });
    const clip = picture?.clip;

    if (frame && picture && isTooSmall(frame, picture)) {
      showErrorToast(t("That picture is too small to look sharp. Choose a larger one."));
      return;
    }

    if (!clip || !frame) {
      onChange({ frame, ring });
    } else if (!(await onCropClip({ clip, part: frame, ring }))) {
      showErrorToast(t("This browser can’t cut that video. Try another one, or a screenshot."));
    }

    setFraming(null);
  }

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="relative flex w-full justify-center">
        <PictureCanvas
          frame={screen.frame}
          framing={framing}
          onFraming={setFraming}
          onRing={rings ? (ring) => onChange({ ring }) : undefined}
          onUnframe={() => setFraming(null)}
          picture={picture}
          ring={screen.ring}
          teaches={teaches}
          tools={
            <Tools
              framing={framing}
              onChange={onChange}
              onCrop={crop}
              onFraming={setFraming}
              rings={rings}
              screen={screen}
            />
          }
        />
      </div>
      {refused && (
        <PictureProblemNote onAgain={() => pictures.sendAgain(screen.id)} problem={refused} />
      )}
    </div>
  );
}
