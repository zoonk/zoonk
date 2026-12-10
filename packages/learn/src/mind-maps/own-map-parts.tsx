"use client";

import { type OwnMindMapView } from "@zoonk/core/mind-maps/own-map-contract";
import { MeterPart, MeterParts } from "@zoonk/ui/components/meter";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { cn } from "@zoonk/ui/lib/utils";
import { LockIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { LearnLink } from "../learn-link";
import { toMindMapSrc } from "./_utils/mind-map-urls";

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
  const t = useExtracted();
  const { image } = map;

  if (image) {
    return (
      <button
        aria-label={t("Open {title}", { title })}
        className="focus-visible:ring-ring/50 bg-card outline-border block aspect-square w-full overflow-hidden rounded-xl outline -outline-offset-1 focus-visible:ring-[3px]"
        onClick={onOpen}
        type="button"
      >
        {/* oxlint-disable-next-line next/no-img-element -- @zoonk/learn doesn't depend on next/image; maps are stored, optimized webp files. */}
        <img
          alt=""
          className="size-full object-cover"
          decoding="async"
          height={image.height}
          src={toMindMapSrc(image.url)}
          width={image.width}
        />
      </button>
    );
  }

  if (map.status === "ready") {
    return null;
  }

  return <Skeleton className="aspect-square w-full rounded-xl" data-slot="mind-map-picture-slot" />;
}

export function PrivateMark() {
  const t = useExtracted();

  return (
    <span className="text-muted-foreground ms-2 inline-flex align-middle">
      <LockIcon aria-hidden="true" className="size-5" />
      <span className="sr-only">{t("Private")}</span>
    </span>
  );
}

export function GuestKeep({ signUp }: { signUp: string }) {
  const t = useExtracted();

  return (
    <p className="text-muted-foreground text-sm">
      <LearnLink className="text-foreground font-medium underline underline-offset-4" href={signUp}>
        {t("Create a free account")}
      </LearnLink>{" "}
      {t({
        description:
          "After the link “Create a free account”, under a mind map a visitor made without one.",
        message: "to keep it.",
      })}
    </p>
  );
}
