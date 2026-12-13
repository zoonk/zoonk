"use client";

import {
  type MindMapImage,
  type MindMapOutline as Outline,
} from "@zoonk/core/mind-maps/mind-map-contract";
import { Button, buttonVariants } from "@zoonk/ui/components/button";
import { DownloadIcon, Maximize2Icon, TextIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import {
  ZoomDialog,
  ZoomDialogControls,
  ZoomDialogDescription,
  ZoomDialogHeader,
  ZoomDialogPopup,
  ZoomDialogTitle,
} from "../_components/zoom-dialog";
import { downloadMindMapPng } from "./_utils/mind-map-png";
import { toMindMapDownloadHref, toMindMapFileName, toMindMapSrc } from "./_utils/mind-map-urls";
import { fitSide } from "./_utils/pan-zoom";
import { MindMapDescription, useMindMapAlt } from "./mind-map-description";
import { MindMapOutline } from "./mind-map-outline";
import { type MindMapSave, MindMapSaveButton } from "./mind-map-save-button";
import { MindMapBitmap } from "./mind-map-thumbnail";
import { usePanZoom } from "./use-pan-zoom";

export function MindMapPictureButton({
  image,
  onOpen,
  priority = false,
  title,
}: {
  image: MindMapImage;
  onOpen: () => void;
  /** The page's first picture, fetched before the rest. */
  priority?: boolean;
  title: string;
}) {
  const t = useExtracted();

  return (
    <button
      aria-label={t("Open {title}", { title })}
      aria-haspopup="dialog"
      className="text-muted-foreground hover:text-foreground focus-visible:ring-ring/50 -my-3 flex w-full cursor-zoom-in flex-col items-center gap-1 rounded-xl outline-none focus-visible:ring-[3px] lg:-mt-6 lg:mb-0 lg:flex-col-reverse"
      onClick={onOpen}
      type="button"
    >
      <MindMapBitmap
        alt=""
        className="outline-border aspect-square h-auto w-full rounded-xl object-contain outline -outline-offset-1"
        fetchPriority={priority ? "high" : undefined}
        image={image}
      />
      <span
        aria-hidden="true"
        className="flex items-center gap-1.5 text-sm font-medium lg:self-end"
      >
        <Maximize2Icon className="size-4" />
        {t("Open")}
      </span>
    </button>
  );
}

/**
 * Downloads the map as PNG, drawn in the browser from the stored picture; where that can't run,
 * the link still downloads the stored file.
 */
export function MindMapDownloadLink({
  className,
  image,
  label,
  title,
}: {
  className: string;
  image: Pick<MindMapImage, "url">;
  /** Shown beside the icon; without it the icon stands alone. */
  label?: string;
  title: string;
}) {
  const t = useExtracted();

  return (
    <a
      className={className}
      download={toMindMapFileName(title)}
      href={toMindMapDownloadHref(image.url)}
      // oxlint-disable-next-line zoonk/held-press-control -- A press before scripts keeps the link's own download of the stored file; once they run, it saves a PNG instead.
      onClick={(event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) {
          return;
        }

        event.preventDefault();
        const link = event.currentTarget;

        void downloadMindMapPng({
          fileName: toMindMapFileName(title, "png"),
          src: toMindMapSrc(image.url),
        }).then((saved) => {
          if (!saved) {
            globalThis.location.assign(link.href);
          }
        });
      }}
    >
      <DownloadIcon aria-hidden="true" />
      {label ?? <span className="sr-only">{t("Download")}</span>}
    </a>
  );
}

function ZoomFrame({
  alt,
  descriptionId,
  image,
  zoom,
}: {
  alt: string;
  descriptionId: string | undefined;
  image: MindMapImage;
  zoom: ReturnType<typeof usePanZoom>;
}) {
  const { fit, frame, frameProps, view, zoomIn, zoomOut } = zoom;
  const side = fitSide(frame);

  return (
    <>
      <div
        className="relative min-h-0 flex-1 cursor-grab touch-none overflow-hidden select-none active:cursor-grabbing"
        {...frameProps}
      >
        {side > 0 && (
          <MindMapBitmap
            alt={alt}
            aria-describedby={descriptionId}
            className="absolute top-1/2 left-1/2 max-w-none rounded-sm"
            draggable={false}
            image={image}
            // Sized rather than scaled, so the browser draws small print sharp at every zoom.
            style={{
              height: side * view.scale,
              transform: `translate(-50%, -50%) translate(${view.x}px, ${view.y}px)`,
              width: side * view.scale,
            }}
          />
        )}
      </div>

      <ZoomDialogControls onFit={fit} onZoomIn={zoomIn} onZoomOut={zoomOut} scale={view.scale} />
    </>
  );
}

function OutlinePane({ outline, pictureFailed }: { outline: Outline; pictureFailed: boolean }) {
  const t = useExtracted();

  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-4 pt-2 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
      <div className="max-w-column mx-auto flex flex-col gap-5">
        {pictureFailed && (
          <p className="text-muted-foreground text-sm">
            {t("Its picture had mistakes, so here's the mind map as text.")}
          </p>
        )}
        <MindMapOutline outline={outline} />
      </div>
    </div>
  );
}

function AsTextToggle({
  onChange,
  pressed,
}: {
  onChange: (pressed: boolean) => void;
  pressed: boolean;
}) {
  const t = useExtracted();

  return (
    <Button
      aria-pressed={pressed}
      onClick={() => onChange(!pressed)}
      size="icon-bar"
      variant={pressed ? "secondary" : "ghost"}
    >
      <TextIcon aria-hidden="true" />
      <span className="sr-only">{t("As text")}</span>
    </Button>
  );
}

/** A map whose picture failed its check opens as text. */
export function MindMapViewer({
  image,
  onOpenChange,
  open,
  outline,
  save,
  title,
}: {
  image: MindMapImage | null;
  onOpenChange: (open: boolean) => void;
  open: boolean;
  outline: Outline | null;
  /** Left out where nothing can be saved, such as an example on a public page. */
  save?: MindMapSave;
  title: string;
}) {
  const descriptionId = useId();
  const alt = useMindMapAlt({ outline, title });
  const barButton = buttonVariants({ edge: "end", size: "icon-bar", variant: "ghost" });
  const [asText, setAsText] = useState(false);
  const zoom = usePanZoom();

  return (
    <ZoomDialog
      onOpenChange={(isOpen) => {
        if (!isOpen) {
          zoom.fit();
          setAsText(false);
        }

        onOpenChange(isOpen);
      }}
      open={open}
    >
      <ZoomDialogPopup
        data-slot="mind-map-viewer"
        onKeyDown={image && !asText ? zoom.onKeyDown : undefined}
      >
        <ZoomDialogHeader>
          <ZoomDialogTitle>{title}</ZoomDialogTitle>

          {image && outline && <AsTextToggle onChange={setAsText} pressed={asText} />}
          {save && <MindMapSaveButton {...save} labelled={false} size="icon-bar" variant="ghost" />}
          {image && <MindMapDownloadLink className={barButton} image={image} title={title} />}
        </ZoomDialogHeader>

        <ZoomDialogDescription zoomable={Boolean(image && !asText)}>{alt}</ZoomDialogDescription>
        {image && <MindMapDescription id={descriptionId} outline={outline} />}

        {image && !asText && (
          <div className="flex min-h-0 min-w-0 flex-1 flex-col">
            <ZoomFrame
              alt={alt}
              descriptionId={outline ? descriptionId : undefined}
              image={image}
              zoom={zoom}
            />
          </div>
        )}

        {(!image || asText) && outline && <OutlinePane outline={outline} pictureFailed={!image} />}
      </ZoomDialogPopup>
    </ZoomDialog>
  );
}
