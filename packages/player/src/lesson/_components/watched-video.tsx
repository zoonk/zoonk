"use client";

import {
  ZoomDialog,
  ZoomDialogHeader,
  ZoomDialogPopup,
} from "@zoonk/learn/_components/zoom-dialog";

/** A company's own video over the page, from the host it's on. */
export function WatchedVideo({
  isOpen,
  onOpenChange,
  title,
  url,
}: {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  title: string;
  url: string;
}) {
  return (
    <ZoomDialog onOpenChange={onOpenChange} open={isOpen}>
      <ZoomDialogPopup className="dark watched-video text-foreground">
        <ZoomDialogHeader title={title} />
        <div className="flex min-h-0 flex-1 items-center justify-center sm:px-6">
          <iframe
            allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
            allowFullScreen
            className="max-h-full w-full border-0"
            // oxlint-disable-next-line react/iframe-missing-sandbox -- Only the players `readVideoAddress` knows, which need their scripts and their own origin to play. None can take the lesson's tab elsewhere.
            sandbox="allow-forms allow-popups allow-popups-to-escape-sandbox allow-presentation allow-same-origin allow-scripts"
            src={url}
            title={title}
          />
        </div>
      </ZoomDialogPopup>
    </ZoomDialog>
  );
}
