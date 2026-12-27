"use client";

import { type MindMapShare, type OwnMindMapView } from "@zoonk/core/mind-maps/own-map-contract";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@zoonk/ui/components/alert-dialog";
import { Button, buttonVariants } from "@zoonk/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@zoonk/ui/components/dropdown-menu";
import { showErrorToast, showSuccessToast } from "@zoonk/ui/components/toast";
import { useClipboard } from "@zoonk/ui/hooks/use-clipboard";
import { cn } from "@zoonk/ui/lib/utils";
import { EllipsisIcon, Share2Icon, TextIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { toWholeUrl } from "../_utils/whole-url";
import { MindMapDownloadLink } from "./mind-map-viewer";
import { type OwnMindMapActions, type OwnMindMapLinks } from "./own-mind-map-actions";

/**
 * A public map shares its own page at once; a private one opens the sheet that says who can see it,
 * asking for its link the first time.
 */
export function useShare({
  actions,
  links,
  map,
  onShared,
}: {
  actions: OwnMindMapActions;
  links: OwnMindMapLinks;
  map: OwnMindMapView;
  onShared: (share: MindMapShare | null) => void;
}) {
  const t = useExtracted();
  const { copy } = useClipboard();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);

  const sharedPage = map.shareCode ? links.sharedPage(map.shareCode) : null;

  const start = async () => {
    if (map.slug) {
      const copied = await copy(toWholeUrl(links.publicPage(map.slug))).then(
        () => true,
        () => false,
      );

      if (copied) {
        showSuccessToast(t("Link copied"));
      }

      return;
    }

    setOpen(true);

    if (map.shareCode) {
      return;
    }

    setPending(true);
    const share = await actions.share(map.id);
    setPending(false);

    if (!share) {
      setOpen(false);
      showErrorToast(t("We couldn’t share this map. Try again."));
      return;
    }

    onShared(share);
  };

  const stop = async () => {
    setPending(true);
    const stopped = await actions.stopSharing(map.id);
    setPending(false);

    if (!stopped) {
      showErrorToast(t("We couldn’t stop sharing. Try again."));
      return;
    }

    setOpen(false);
    onShared({ shareCode: null, slug: null });
    showSuccessToast(t("The link no longer opens this map."));
  };

  return { open, pending, setOpen, sharedPage, start, stop };
}

export function DeleteDialog({
  onConfirm,
  onOpenChange,
  open,
  pending,
  privateMap,
}: {
  onConfirm: () => void;
  onOpenChange: (open: boolean) => void;
  open: boolean;
  pending: boolean;
  privateMap: boolean;
}) {
  const t = useExtracted();

  return (
    <AlertDialog onOpenChange={onOpenChange} open={open}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t("Delete this map?")}</AlertDialogTitle>
          <AlertDialogDescription>
            {privateMap
              ? t("Its link stops working. Files you added stay in your library.")
              : t("It leaves your list. Anyone can still find the map itself.")}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{t("Cancel")}</AlertDialogCancel>
          <AlertDialogAction busy={pending} enter="off" onClick={onConfirm} variant="destructive">
            {t("Delete")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export function MapMenu({
  onDelete,
  onStopSharing,
}: {
  onDelete: () => void;
  onStopSharing?: () => void;
}) {
  const t = useExtracted();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            edge="end"
            icon={<EllipsisIcon aria-hidden="true" />}
            size="icon-bar"
            variant="ghost"
          />
        }
      >
        <span className="sr-only">
          {t({
            description:
              "[other-options] A menu or section of other options and links, like an app's “More” menu.",
            message: "More",
          })}
        </span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        {onStopSharing && (
          <DropdownMenuItem onClick={onStopSharing}>{t("Stop sharing")}</DropdownMenuItem>
        )}
        <DropdownMenuItem onClick={onDelete} variant="destructive">
          {t("Delete")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** On a phone the download takes the first row and the other two share the second. */
const ACTION_CLASS = cn(
  buttonVariants({ size: "lg", variant: "outline" }),
  "col-span-2 sm:col-auto",
);

export function MapActions({
  asText,
  map,
  onAsText,
  onShare,
  sharing,
  title,
}: {
  asText: boolean;
  map: OwnMindMapView;
  onAsText: () => void;
  onShare: () => void;
  sharing: boolean;
  title: string;
}) {
  const t = useExtracted();

  return (
    <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap" data-slot="mind-map-actions">
      {map.image && (
        <MindMapDownloadLink
          className={ACTION_CLASS}
          image={map.image}
          label={t({
            description: "A button that downloads a mind map's picture as a PNG file.",
            message: "Download as PNG",
          })}
          title={title}
        />
      )}
      <Button
        busy={sharing}
        className="min-w-0"
        icon={<Share2Icon aria-hidden="true" />}
        onClick={onShare}
        size="lg"
        variant="outline"
      >
        {t("Share")}
      </Button>
      {map.image && map.outline && (
        <Button
          aria-pressed={asText}
          className="aria-pressed:bg-secondary min-w-0"
          icon={<TextIcon aria-hidden="true" />}
          onClick={onAsText}
          size="lg"
          variant="outline"
        >
          {t({
            description:
              "A button under a mind map's picture that shows the map's words written out below it, to read; pressed again, it hides them.",
            message: "Read as text",
          })}
        </Button>
      )}
    </div>
  );
}
