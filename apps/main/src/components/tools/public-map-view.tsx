"use client";

import { MapMaker } from "@/components/tools/lazy-tool-boxes";
import { postFromBrowser } from "@/lib/api/browser-api";
import { ensureGuestSession } from "@/lib/guest/ensure-guest-session";
import {
  type MindMapImage,
  type MindMapOutline as Outline,
} from "@zoonk/core/mind-maps/mind-map-contract";
import { toMindMapSrc } from "@zoonk/learn/mind-maps/_utils/mind-map-urls";
import { MindMapOutline } from "@zoonk/learn/mind-maps/mind-map-outline";
import { MindMapSaveButton } from "@zoonk/learn/mind-maps/mind-map-save-button";
import { MindMapDownloadLink, MindMapViewer } from "@zoonk/learn/mind-maps/mind-map-viewer";
import { Button, buttonVariants } from "@zoonk/ui/components/button";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { showErrorToast, showSuccessToast } from "@zoonk/ui/components/toast";
import { useClipboard } from "@zoonk/ui/hooks/use-clipboard";
import { cn } from "@zoonk/ui/lib/utils";
import { Share2Icon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";

/** On a phone the download takes the first row and the other two share the second. */
const ACTION_CLASS = cn(
  buttonVariants({ size: "lg", variant: "outline" }),
  "col-span-2 sm:col-auto",
);

/**
 * Keeps a public map in the visitor's list, the bookmark every saved map wears; a visitor becomes a
 * guest, whose list moves to their account.
 */
function SaveMap({ slug }: { slug: string }) {
  const t = useExtracted("mindMapMaker");
  const [saved, setSaved] = useState(false);

  const save = async () => {
    setSaved(true);
    const guest = await ensureGuestSession().catch(() => null);

    const response =
      guest?.status === "ready"
        ? await postFromBrowser({ path: `/v1/library/mind-maps/${encodeURIComponent(slug)}/save` })
        : null;

    if (!response?.ok) {
      setSaved(false);
      showErrorToast(t("We couldn't save this map. Try again."));
      return;
    }

    showSuccessToast(t("Saved to your mind maps."));
  };

  return (
    <MindMapSaveButton
      className="min-w-0"
      onToggle={() => {
        if (!saved) {
          void save();
        }
      }}
      saved={saved}
      size="lg"
    />
  );
}

function ShareButton({ className }: { className?: string }) {
  const t = useExtracted("mindMapMaker");
  const { copy } = useClipboard();

  return (
    <Button
      className={cn("min-w-0", className)}
      icon={<Share2Icon aria-hidden="true" />}
      onClick={() =>
        void copy(globalThis.location.href).then(
          () => showSuccessToast(t("Link copied")),
          () => showErrorToast(t("We couldn't copy the link.")),
        )
      }
      size="lg"
      variant="outline"
    >
      {t("Share")}
    </Button>
  );
}

/**
 * A map anyone with its address can open: its picture (once it passed its check), its title, what
 * to do with it, the map as text, and the maker for one of their own. A public map's page and a
 * private map's share link draw this one piece; only a public map can be saved.
 */
export function PublicMapView({
  image,
  outline,
  slug,
  title,
}: {
  image: MindMapImage | null;
  outline: Outline | null;
  /** A public map's address, which saving needs; null for a private map shared by link. */
  slug: string | null;
  title: string;
}) {
  const t = useExtracted("mindMapMaker");
  const [viewing, setViewing] = useState(false);

  return (
    <div className="grid gap-10 lg:grid-cols-12 lg:gap-x-12" data-slot="public-map">
      <div className="min-w-0 lg:col-span-7">
        {image ? (
          <button
            aria-label={t("Open {title}", { title })}
            className="focus-visible:ring-ring/50 bg-card outline-border block aspect-square w-full overflow-hidden rounded-xl outline -outline-offset-1 focus-visible:ring-[3px]"
            onClick={() => setViewing(true)}
            type="button"
          >
            {/* oxlint-disable-next-line next/no-img-element -- A stored, optimized webp map; its square is held by the button. */}
            <img
              alt=""
              className="size-full object-cover"
              decoding="async"
              fetchPriority="high"
              height={image.height}
              src={toMindMapSrc(image.url)}
              width={image.width}
            />
          </button>
        ) : (
          outline === null && <Skeleton className="aspect-square w-full rounded-xl" />
        )}

        {!image && outline && <MindMapOutline outline={outline} />}
      </div>

      <div className="flex min-w-0 flex-col gap-6 lg:col-span-5">
        <h1 className="text-headline long-words text-balance">{title}</h1>

        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
          {image && (
            <MindMapDownloadLink
              className={ACTION_CLASS}
              image={image}
              label={t({
                description: "A button that downloads a mind map's picture as a PNG file.",
                message: "Download as PNG",
              })}
              title={title}
            />
          )}
          <ShareButton className={slug ? undefined : "col-span-2 sm:col-auto"} />
          {slug && <SaveMap slug={slug} />}
        </div>

        {image && outline && <MindMapOutline outline={outline} />}

        <section aria-labelledby="make-your-own" className="flex flex-col gap-4 border-t pt-8">
          <h2 className="text-section" id="make-your-own">
            {t({
              description:
                "A section under a mind map anyone can open: the box to make a map of one's own.",
              message: "Make your own",
            })}
          </h2>
          <MapMaker />
        </section>
      </div>

      {image && (
        <MindMapViewer
          image={image}
          onOpenChange={setViewing}
          open={viewing}
          outline={outline}
          title={title}
        />
      )}
    </div>
  );
}
