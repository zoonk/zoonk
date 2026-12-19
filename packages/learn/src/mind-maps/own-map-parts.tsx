"use client";

import { type OwnMindMapView } from "@zoonk/core/mind-maps/own-map-contract";
import { MeterPart, MeterParts } from "@zoonk/ui/components/meter";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { cn } from "@zoonk/ui/lib/utils";
import { PendingLink } from "@zoonk/ui/patterns/links/pending-link";
import { useExtracted } from "next-intl";
import { MindMapPictureButton } from "./mind-map-viewer";

type Step = "drawing" | "reading" | "writing";

const STEPS: readonly Step[] = ["reading", "writing", "drawing"];

function currentStep(map: OwnMindMapView): Step {
  if (map.status === "reading") {
    return "reading";
  }

  return map.outline ? "drawing" : "writing";
}

/** Where the map is: understanding what was asked, outlining its ideas, drawing its picture. */
export function MapProgress({ map }: { map: OwnMindMapView }) {
  const t = useExtracted();
  const current = STEPS.indexOf(currentStep(map));

  const labels: Record<Step, string> = {
    drawing: t({
      description:
        "A step under a progress bar while a mind map is made: its picture is being drawn. Not a school subject or a language skill.",
      message: "Drawing",
    }),
    reading: t({
      description:
        "A step under a progress bar while a mind map is made: what the learner asked is being understood. Not a school subject or a language skill.",
      message: "Understanding",
    }),
    writing: t({
      description:
        "A step under a progress bar while a mind map is made: its outline of ideas is being written. Not a school subject or a language skill.",
      message: "Outlining",
    }),
  };

  return (
    <div className="flex flex-col gap-2" data-slot="mind-map-progress">
      <p className="sr-only" role="status">
        {labels[STEPS[current] ?? "reading"]}
      </p>
      <MeterParts className="h-2">
        {STEPS.map((step, index) => (
          <MeterPart
            className={cn(index < current && "bg-success", index === current && "bg-success/35")}
            key={step}
          />
        ))}
      </MeterParts>
      <ol aria-hidden="true" className="grid grid-cols-3 gap-0.5 text-xs">
        {STEPS.map((step, index) => (
          <li
            className={cn(
              index === current ? "text-foreground font-medium" : "text-muted-foreground",
            )}
            key={step}
          >
            {labels[step]}
          </li>
        ))}
      </ol>
    </div>
  );
}

/**
 * On a wide screen the map grows with the page, but never so tall that what to do with it leaves
 * the window.
 */
const PICTURE_SIZE_CLASS = "w-full lg:max-w-[min(100%,calc(100dvh-14rem))]";

/** The picture's square, held from the first frame so nothing under it moves when it arrives. */
export function PictureSlot({
  map,
  onOpen,
  title,
}: {
  map: OwnMindMapView;
  onOpen: () => void;
  title: string;
}) {
  const { image } = map;

  if (image) {
    return (
      <div className={PICTURE_SIZE_CLASS}>
        <MindMapPictureButton image={image} onOpen={onOpen} title={title} />
      </div>
    );
  }

  if (map.status === "ready") {
    return null;
  }

  return (
    <Skeleton
      className={cn(PICTURE_SIZE_CLASS, "aspect-square rounded-xl")}
      data-slot="mind-map-picture-slot"
    />
  );
}

export function GuestKeep({ signUp }: { signUp: string }) {
  const t = useExtracted();

  return (
    <p className="text-muted-foreground text-sm">
      <PendingLink className="text-foreground soft-link font-medium" href={signUp}>
        {t("Create a free account")}
      </PendingLink>{" "}
      {t({
        description:
          "After the link “Create a free account”, under a mind map a visitor made without one.",
        message: "to keep it.",
      })}
    </p>
  );
}
