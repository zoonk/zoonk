"use client";

import { PageStartMark } from "@/components/public/page-start";
import { MapMaker } from "@/components/tools/lazy-tool-boxes";
import {
  type MindMapImage,
  type MindMapOutline as Outline,
} from "@zoonk/core/mind-maps/mind-map-contract";
import { libraryMindMapSaveSchema } from "@zoonk/core/mind-maps/own-map-contract";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { MindMapOutline } from "@zoonk/learn/mind-maps/mind-map-outline";
import { MindMapSaveButton } from "@zoonk/learn/mind-maps/mind-map-save-button";
import {
  MindMapDownloadLink,
  MindMapPictureButton,
  MindMapViewer,
} from "@zoonk/learn/mind-maps/mind-map-viewer";
import { usePathname } from "@zoonk/learner-web/i18n/navigation";
import {
  getFromBrowser,
  postFromBrowser,
  sendFromBrowser,
} from "@zoonk/learner-web/lib/api/browser-api";
import { ensureGuestSession } from "@zoonk/learner-web/lib/guest/ensure-guest-session";
import { getSessionHint } from "@zoonk/learner-web/lib/learner/session-hint";
import { Button, buttonVariants } from "@zoonk/ui/components/button";
import { Field, Headline } from "@zoonk/ui/components/poster-field";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { showErrorToast, showSuccessToast } from "@zoonk/ui/components/toast";
import { useClipboard } from "@zoonk/ui/hooks/use-clipboard";
import { cn } from "@zoonk/ui/lib/utils";
import { ShareIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useEffect, useState } from "react";
import { z } from "zod";

/** On a phone the download takes the first row and the other two share the second. */
const ACTION_CLASS = cn(
  buttonVariants({ size: "lg", variant: "outline" }),
  "col-span-2 sm:col-auto",
);

type MapSave = { slug: string };

function savedPath(slug: string) {
  return `/v1/library/mind-maps/${encodeURIComponent(slug)}/save` as const;
}

/** The learner's own row for the map when they saved it; a visitor with no session has none. */
async function readSavedId(slug: string): Promise<string | null> {
  if (getSessionHint() === "none") {
    return null;
  }

  const response = await getFromBrowser(savedPath(slug));

  if (!response?.ok) {
    return null;
  }

  return (
    libraryMindMapSaveSchema.safeParse(await response.json().catch(() => null)).data?.mindMapId ??
    null
  );
}

const savedSchema = z.object({ mindMap: z.object({ id: z.string() }) });

async function saveMap(slug: string): Promise<string | null> {
  const guest = await ensureGuestSession().catch(() => null);

  const response =
    guest?.status === "ready" ? await postFromBrowser({ path: savedPath(slug) }) : null;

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
 * again; a visitor becomes a guest, whose list moves to their account. Whether it's saved is asked
 * from the browser once the page shows, so the page is the same for everyone; until then the
 * button waits.
 */
function SaveMap({ save }: { save: MapSave }) {
  const t = useExtracted("mindMapMaker");
  const [savedId, setSavedId] = useState<string | null>(null);
  const [known, setKnown] = useState(false);
  const [pending, setPending] = useState(false);
  const removeFailed = useChangeSaveFailed(t("Couldn’t remove this map. Try again."));
  const saveFailed = useChangeSaveFailed(t("Couldn’t save this map. Try again."));

  useEffect(() => {
    let current = true;

    void readSavedId(save.slug).then((id) => {
      if (current) {
        setSavedId(id);
        setKnown(true);
      }
    });

    return () => {
      current = false;
    };
  }, [save.slug]);

  const toggle = async () => {
    setPending(true);

    if (savedId) {
      const removed = await removeMap(savedId);
      setPending(false);

      if (removed) {
        setSavedId(null);
      } else {
        removeFailed();
      }

      return;
    }

    const id = await saveMap(save.slug);
    setPending(false);

    if (!id) {
      saveFailed();
      return;
    }

    setSavedId(id);
    showSuccessToast(t("Saved to your mind maps."));
  };

  return (
    <MindMapSaveButton
      className="min-w-0"
      disabled={!known}
      onToggle={() => {
        if (known && !pending) {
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
  const pathname = usePathname();

  return (
    <Button
      className={cn("min-w-0", className)}
      icon={<ShareIcon aria-hidden="true" />}
      onClick={() =>
        void copy(`${globalThis.location.origin}${pathname}`).then((isDone) =>
          isDone
            ? showSuccessToast(t("Link copied"))
            : showErrorToast(t("We couldn’t copy the link.")),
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
    <div data-slot="public-map">
      <Field first tone="peach">
        <div className="st-wrap st-shared-map">
          <div className="st-shared-map-picture st-card">
            {/* A visitor's phone shows the start pinned at its foot once the map has scrolled away. */}
            <PageStartMark />
            {image ? (
              <MindMapPictureButton
                image={image}
                onOpen={() => setViewing(true)}
                priority
                title={title}
              />
            ) : (
              outline === null && <Skeleton className="aspect-square w-full rounded-xl" />
            )}

            {!image && outline && <MindMapOutline outline={outline} />}
          </div>

          <div className="st-shared-map-words">
            <Headline as="h1" className="long-words" size="small">
              {title}
            </Headline>
            <div className="mt-8 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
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
              {save && <SaveMap save={save} />}
            </div>
          </div>
        </div>
      </Field>

      <Field tone="paper">
        <div className="st-wrap st-room st-shared-map-more">
          {image && outline && <MindMapOutline outline={outline} />}

          <section aria-labelledby="make-your-own">
            <Headline id="make-your-own" size="small">
              {t({
                description:
                  "A section under a mind map anyone can open: the box to make a map of one's own.",
                message: "Make your own",
              })}
            </Headline>
            <div className="mt-6">
              <MapMaker />
            </div>
          </section>
        </div>
      </Field>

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
