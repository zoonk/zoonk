"use client";

import { MapMaker } from "@/components/tools/lazy-tool-boxes";
import { postFromBrowser, sendFromBrowser } from "@/lib/api/browser-api";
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
import { Suspense, use, useState } from "react";
import { z } from "zod";

/** On a phone the download takes the first row and the other two share the second. */
const ACTION_CLASS = cn(
  buttonVariants({ size: "lg", variant: "outline" }),
  "col-span-2 sm:col-auto",
);

type MapSave = {
  /** The learner's own row for the map when they saved it, read after the page shows. */
  savedId: Promise<string | null>;
  slug: string;
};

const savedSchema = z.object({ mindMap: z.object({ id: z.string() }) });

async function saveMap(slug: string): Promise<string | null> {
  const guest = await ensureGuestSession().catch(() => null);

  const response =
    guest?.status === "ready"
      ? await postFromBrowser({ path: `/v1/library/mind-maps/${encodeURIComponent(slug)}/save` })
      : null;

  if (!response?.ok) {
    return null;
  }

  return savedSchema.safeParse(await response.json().catch(() => null)).data?.mindMap.id ?? null;
}

async function removeMap(id: string): Promise<boolean> {
  const response = await sendFromBrowser({
    method: "DELETE",
    path: `/v1/mind-maps/${encodeURIComponent(id)}`,
  });

  return Boolean(response?.ok);
}

/**
 * Keeps a public map in the visitor's list, the bookmark every saved map wears, or takes it out
 * again; a visitor becomes a guest, whose list moves to their account.
 */
function SaveMap({ save }: { save: MapSave }) {
  const t = useExtracted("mindMapMaker");
  const [savedId, setSavedId] = useState(use(save.savedId));
  const [pending, setPending] = useState(false);

  const toggle = async () => {
    setPending(true);

    if (savedId) {
      const removed = await removeMap(savedId);
      setPending(false);

      if (removed) {
        setSavedId(null);
      } else {
        showErrorToast(t("We couldn't remove this map. Try again."));
      }

      return;
    }

    const id = await saveMap(save.slug);
    setPending(false);

    if (!id) {
      showErrorToast(t("We couldn't save this map. Try again."));
      return;
    }

    setSavedId(id);
    showSuccessToast(t("Saved to your mind maps."));
  };

  return (
    <MindMapSaveButton
      className="min-w-0"
      onToggle={() => {
        if (!pending) {
          void toggle();
        }
      }}
      saved={pending ? !savedId : Boolean(savedId)}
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
  save,
  title,
}: {
  image: MindMapImage | null;
  outline: Outline | null;
  /** A public map's; null for a private map shared by link, which can't be saved. */
  save: MapSave | null;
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
          <ShareButton className={save ? undefined : "col-span-2 sm:col-auto"} />
          {save && (
            // Whether the learner saved it arrives just after the map; until then the button waits.
            <Suspense
              fallback={
                <MindMapSaveButton
                  className="min-w-0"
                  disabled
                  onToggle={() => null}
                  saved={false}
                  size="lg"
                />
              }
            >
              <SaveMap save={save} />
            </Suspense>
          )}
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
