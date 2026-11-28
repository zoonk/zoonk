"use client";

import {
  type ChapterMindMapView,
  type MindMapImage,
  type MindMapOutline as Outline,
} from "@zoonk/core/mind-maps/mind-map-contract";
import { Button, buttonVariants } from "@zoonk/ui/components/button";
import { Spinner } from "@zoonk/ui/components/spinner";
import { Maximize2Icon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { MindMapLimitNotice } from "../_components/help-limit-notice";
import { KindDot } from "../_components/kind-tile";
import { ListRowDescription, ListRowTitle } from "../_components/list-group";
import { StatusRegion } from "../_components/status-region";
import { Surface } from "../_components/surface";
import { useHeldSlot } from "../_utils/use-held-slot";
import { useLearnRoutes } from "../learn-context";
import { LearnLink } from "../learn-link";
import { useStateLines } from "./mind-map-copy";
import { MindMapDescription } from "./mind-map-description";
import { MindMapOutline } from "./mind-map-outline";
import { type MindMapSave } from "./mind-map-save-button";
import { MindMapThumbnail } from "./mind-map-thumbnail";
import { MindMapDownloadLink, MindMapViewer } from "./mind-map-viewer";
import { type MindMapRequest, useLiveRefusal } from "./use-mind-map-request";

const STATE_TEXT_CLASS = "text-muted-foreground text-sm";

function MindMapPicture({
  image,
  outline,
  save,
  title,
}: {
  image: MindMapImage;
  outline: Outline;
  save: MindMapSave;
  title: string;
}) {
  const t = useExtracted();
  const [open, setOpen] = useState(false);
  const descriptionId = useId();
  const action = buttonVariants({ size: "sm", variant: "ghost" });

  return (
    <Surface className="overflow-hidden" data-slot="mind-map-picture">
      <MindMapDescription id={descriptionId} outline={outline} />
      <button
        aria-haspopup="dialog"
        aria-describedby={descriptionId}
        className="focus-visible:ring-ring/50 held-pressed:brightness-90 dark:held-pressed:brightness-125 block w-full outline-none focus-visible:ring-[3px] focus-visible:ring-inset"
        onClick={() => setOpen(true)}
        type="button"
      >
        <MindMapThumbnail
          className="aspect-square h-auto w-full object-cover"
          image={image}
          outline={outline}
          sizes="20rem"
          title={title}
        />
      </button>

      <div className="border-border/60 flex items-center gap-1 border-t px-2 py-1.5">
        <Button aria-haspopup="dialog" onClick={() => setOpen(true)} size="sm" variant="ghost">
          <Maximize2Icon aria-hidden="true" data-icon="inline-start" />
          {t("Full screen")}
        </Button>
        <MindMapDownloadLink className={action} image={image} label={t("Download")} title={title} />
      </div>

      <MindMapViewer
        image={image}
        onOpenChange={setOpen}
        open={open}
        outline={outline}
        save={save}
        title={title}
      />
    </Surface>
  );
}

function MindMapText({ outline }: { outline: Outline }) {
  const t = useExtracted();

  return (
    <div className="flex flex-col gap-4" data-slot="mind-map-text">
      <p className={STATE_TEXT_CLASS}>
        {t("Its picture had mistakes, so here's the mind map as text.")}
      </p>
      <MindMapOutline outline={outline} titled />
    </div>
  );
}

/** Drawn as the list rows beside it: the mark, then the title, its lines and its action on one edge. */
function StateHeading({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-baseline gap-3 py-2.75">
      <span className="flex w-4 shrink-0 justify-center">
        <KindDot className="-translate-y-px" kind="mindMap" />
      </span>
      <div className="flex min-w-0 flex-1 flex-col items-start gap-3">{children}</div>
    </div>
  );
}

function MapRequest({
  plus,
  request,
  view,
}: {
  plus: boolean;
  request: MindMapRequest;
  view: ChapterMindMapView;
}) {
  const t = useExtracted();
  const routes = useLearnRoutes();
  const { create, isPending, retry } = request;
  const { limit, shown } = useLiveRefusal(request, view.status);
  const slot = useHeldSlot<HTMLDivElement>(limit !== null && !isPending);
  const { hint, line } = useStateLines({ place: "chapter", plus, shown, view });
  const working = shown === "drawing" || shown === "writingLessons";
  const failure = shown === "failed" || shown === "unreachable";
  const canCreate = shown === "available" || (shown === "refused" && limit?.status === "slowDown");

  return (
    <div className="flex flex-col gap-4" data-slot="mind-map-request" ref={slot}>
      <StateHeading>
        <div aria-live="polite" className="flex flex-col gap-px">
          <ListRowTitle>{t("Mind map")}</ListRowTitle>
          {line && <ListRowDescription>{line}</ListRowDescription>}
          {hint && <ListRowDescription>{hint}</ListRowDescription>}
        </div>

        {(failure || canCreate) && (
          <Button busy={isPending} onClick={failure ? retry : create} size="sm" variant="outline">
            {failure ? t("Try again") : t("Create")}
          </Button>
        )}
      </StateHeading>

      {working && (
        <Spinner
          aria-hidden="true"
          className="text-muted-foreground mx-auto size-5"
          role="presentation"
        />
      )}

      <StatusRegion>
        {limit && !isPending && (
          <MindMapLimitNotice limit={limit} linkComponent={LearnLink} routes={routes} />
        )}
      </StatusRegion>
    </div>
  );
}

/**
 * A chapter's map in its page's sidebar, where there's room for the picture itself. It shows the
 * request the page's row follows, so both say the same thing at once.
 */
export function MindMapAside({
  plus,
  request,
  view,
}: {
  plus: boolean;
  request: MindMapRequest;
  view: ChapterMindMapView;
}) {
  const { shown } = request;

  if (shown === "unavailable") {
    return null;
  }

  if (shown === "ready" && view.outline) {
    return view.image ? (
      <MindMapPicture
        image={view.image}
        outline={view.outline}
        save={request.save}
        title={view.title}
      />
    ) : (
      <MindMapText outline={view.outline} />
    );
  }

  return <MapRequest plus={plus} request={request} view={view} />;
}
