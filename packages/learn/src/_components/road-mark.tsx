"use client";

import { cn } from "@zoonk/ui/lib/utils";
import { LearnLink } from "../learn-link";
import { getPosition } from "./road-line";
import { PlaceMark, usePlaceName } from "./road-marks";
import { type RoadPlace, type RoadStage } from "./road-places";

const MARK_CLASS = "relative grid shrink-0 place-items-center";

const LINK_CLASS =
  "hit-area press focus-visible:outline-ring/50 rounded-full outline-none focus-visible:outline-3 focus-visible:outline-solid focus-visible:outline-offset-2";

/** A place on the road and what it opens, or only its name for one that can't be pressed. */
export function RoadMark({
  className,
  href,
  isPicture,
  onNear,
  onOpen,
  place,
  ...look
}: Omit<React.ComponentProps<typeof PlaceMark>, "place"> & {
  className: string;
  href: string | null;
  isPicture: boolean;
  onNear?: (stage: RoadStage) => void;
  onOpen?: (stage: RoadStage) => void;
  place: RoadPlace;
}) {
  const name = usePlaceName()(place);
  const { offset, stage } = place;
  const isStage = place.kind === "stage";
  const near = isStage && onNear ? () => onNear(stage) : undefined;
  const opensHere = isStage ? onOpen : undefined;
  const isShown = look.isSeen || (isStage && offset === 0);
  const mark = <PlaceMark {...look} place={place} />;

  return (
    <li
      className={cn("absolute inset-y-0 w-0 place-items-center justify-center", className)}
      data-stage={isStage ? stage.id : undefined}
      style={{ insetInlineStart: getPosition(offset) }}
    >
      {href ? (
        <LearnLink
          aria-current={isShown ? "page" : undefined}
          aria-label={name}
          className={cn(MARK_CLASS, LINK_CLASS)}
          href={href}
          onFocus={near}
          onMouseEnter={near}
          onNavigate={
            opensHere &&
            ((event) => {
              event.preventDefault();
              opensHere(stage);
            })
          }
          onTouchStart={near}
          prefetch={opensHere ? false : undefined}
        >
          {mark}
        </LearnLink>
      ) : (
        <span className={MARK_CLASS}>
          {mark}
          {!isPicture && <span className="sr-only">{name}</span>}
        </span>
      )}
    </li>
  );
}
