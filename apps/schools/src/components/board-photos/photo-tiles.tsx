"use client";

import { getBoardPhotoPath } from "@/lib/school-paths";
import { type BoardPhotos } from "@zoonk/core/schools/day/board-photos";
import { MOST_FILES } from "@zoonk/core/schools/work/work-file-names";
import { Button } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { CameraIcon, XIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useFileName } from "../work/use-file-name";
import { type useBoardPhotos } from "./use-board-photos";

/** A board is wider than it's tall. */
const TILE_CLASS = "bg-muted relative flex aspect-[4/3] overflow-hidden rounded-xl";

function Tiles({ children }: React.PropsWithChildren) {
  return <ul className="grid max-w-xl grid-cols-3 gap-2.5 sm:grid-cols-4">{children}</ul>;
}

function RemovePhoto({ name, onRemove }: { name: string; onRemove: () => void }) {
  const t = useExtracted();

  return (
    <Button
      aria-label={t("Remove {name}", { name })}
      className="hit-area bg-background absolute inset-e-1.5 top-1.5 rounded-full shadow"
      onClick={onRemove}
      size="icon-xs"
      type="button"
      variant="ghost"
    >
      <XIcon aria-hidden="true" />
    </Button>
  );
}

/** What was on the board, each opening at full size. With `onRemove` it can still be taken out. */
export function BoardTiles({
  board: { photos, sessionId },
  onRemove,
}: {
  board: BoardPhotos;
  onRemove?: (name: string) => void;
}) {
  const nameFile = useFileName();

  return (
    <Tiles>
      {photos.map((name, index) => {
        const label = nameFile("photo", index + 1);
        const src = getBoardPhotoPath({ name, sessionId });

        return (
          <li className={TILE_CLASS} key={name}>
            <a
              className="focus-visible:ring-ring/50 size-full outline-none focus-visible:ring-[3px] focus-visible:ring-inset"
              href={src}
              rel="noreferrer"
              target="_blank"
            >
              {/* oxlint-disable-next-line nextjs/no-img-element -- It opens only with this session, so no image service may fetch it. */}
              <img alt={label} className="size-full object-cover" src={src} />
            </a>
            {onRemove && <RemovePhoto name={label} onRemove={() => onRemove(name)} />}
          </li>
        );
      })}
    </Tiles>
  );
}

/** The camera, then what it took, none of it sent yet. */
export function PickPhotos({
  board: { add, leftIds, photos, remove },
  isSending,
}: {
  board: ReturnType<typeof useBoardPhotos>;
  /** What's here is on its way, so nothing is added or taken out. */
  isSending: boolean;
}) {
  const t = useExtracted();
  const nameFile = useFileName();

  return (
    <Tiles>
      {photos.map(({ file, id }, index) => {
        const label = nameFile("photo", index + 1);

        return (
          <li className={TILE_CLASS} key={id}>
            {/* oxlint-disable-next-line nextjs/no-img-element -- This photo is still on the device. */}
            <img
              alt={label}
              className="size-full object-cover"
              ref={(image) => {
                if (!image) {
                  return;
                }

                const src = URL.createObjectURL(file);
                image.src = src;
                return () => URL.revokeObjectURL(src);
              }}
            />
            {!isSending && !leftIds.includes(id) && (
              <RemovePhoto name={label} onRemove={() => remove(id)} />
            )}
          </li>
        );
      })}
      {photos.length < MOST_FILES && (
        <li>
          <label
            className={cn(
              TILE_CLASS,
              "border-input text-muted-foreground hover:bg-muted/50 has-focus-visible:border-ring has-focus-visible:ring-ring/50 cursor-pointer items-center justify-center border border-dashed bg-transparent has-focus-visible:ring-[3px] has-disabled:pointer-events-none has-disabled:opacity-50",
            )}
          >
            <CameraIcon aria-hidden="true" className="size-6" />
            <span className="sr-only">{t("Add a photo")}</span>
            <input
              accept="image/*"
              capture="environment"
              className="sr-only"
              disabled={isSending}
              multiple
              onChange={({ target }) => {
                add([...(target.files ?? [])].slice(0, MOST_FILES - photos.length));
                target.value = "";
              }}
              type="file"
            />
          </label>
        </li>
      )}
    </Tiles>
  );
}
