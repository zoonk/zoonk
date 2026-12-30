"use client";

import { type DraftScreen } from "@zoonk/core/brands/lesson-drafts/draft-contract";
import { SortableList, useTileDrag } from "@zoonk/learn/_components/sortable-list";
import { placePicture } from "@zoonk/player/lesson/_utils/picture-place";
import { HorizontalScroll } from "@zoonk/ui/components/horizontal-scroll";
import { Spinner } from "@zoonk/ui/components/spinner";
import { cn } from "@zoonk/ui/lib/utils";
import {
  ChartColumnBigIcon,
  CircleHelpIcon,
  ColumnsIcon,
  ImageIcon,
  ImagesIcon,
  type LucideIcon,
  PlayIcon,
  SquareArrowOutUpRightIcon,
} from "lucide-react";
import { useExtracted } from "next-intl";
import { useEffect, useRef } from "react";
import { WHOLE } from "./areas";
import { type LessonPictures } from "./use-pictures";
import { useScreenName } from "./use-screen-words";

/** Where the strip ends: what the lesson leads to. */
export const END = "end";

const TILE_CLASS =
  "bg-muted/40 focus-visible:ring-ring/50 relative flex h-16 w-13 items-center justify-center overflow-hidden rounded-lg border ring-offset-background ring-offset-2 outline-none focus-visible:ring-3 aria-[current]:border-transparent aria-[current]:ring-foreground aria-[current]:ring-2";

const ICONS: Record<DraftScreen["type"], LucideIcon> = {
  bars: ChartColumnBigIcon,
  compare: ColumnsIcon,
  picture: ImageIcon,
  try: CircleHelpIcon,
  which: ImagesIcon,
};

function TilePicture({ pictures, screen }: { pictures: LessonPictures; screen: DraftScreen }) {
  const Icon = ICONS[screen.type];

  if (screen.type !== "picture") {
    return <Icon aria-hidden="true" className="text-muted-foreground size-5" />;
  }

  const { isSending, picture } = pictures.at(screen.id, screen.pictureId);

  if (!picture) {
    return isSending ? (
      <Spinner aria-hidden="true" />
    ) : (
      <Icon aria-hidden="true" className="text-muted-foreground size-5" />
    );
  }

  const frame = screen.frame ?? WHOLE;
  const ratio = (picture.width * frame.width) / (picture.height * frame.height);

  return (
    <>
      {/* The part people see, as large as covers the tile, from its top. */}
      <span
        className="absolute top-0 left-1/2 block min-h-full min-w-full -translate-x-1/2 overflow-hidden"
        style={{ aspectRatio: ratio, ...(ratio > 1 ? { height: "100%" } : { width: "100%" }) }}
      >
        {/* oxlint-disable-next-line next/no-img-element -- A private picture, or one still on this device. */}
        <img
          alt=""
          className="absolute max-w-none"
          draggable={false}
          src={picture.url}
          style={placePicture(frame)}
        />
      </span>
      {picture.clip && (
        <PlayIcon
          aria-hidden="true"
          className="absolute right-1 bottom-1 size-3 fill-white stroke-black stroke-2 [paint-order:stroke]"
        />
      )}
    </>
  );
}

function Tile({
  children,
  hasProblem,
  isCurrent,
  name,
  onPick,
}: {
  children: React.ReactNode;
  hasProblem: boolean;
  isCurrent: boolean;
  name: string;
  onPick: () => void;
}) {
  const t = useExtracted();
  const { isDragging, listeners } = useTileDrag();
  const tile = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (isCurrent) {
      tile.current?.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
  }, [isCurrent]);

  return (
    <button
      aria-current={isCurrent || undefined}
      aria-label={hasProblem ? t("{name}, not finished", { name }) : name}
      className={cn(TILE_CLASS, "press", isDragging && "shadow-md")}
      onClick={onPick}
      ref={tile}
      type="button"
      {...listeners}
    >
      {children}
      {hasProblem && (
        <span
          aria-hidden="true"
          className="bg-warning ring-background absolute top-1 right-1 size-2 rounded-full ring-2"
        />
      )}
    </button>
  );
}

/** The whole lesson on one line: each screen in its order, a place to add one, and where it leads. */
export function LessonStrip({
  add,
  current,
  onPick,
  onReorder,
  pictures,
  problems,
  screens,
}: {
  add: React.ReactNode;
  /** A screen's id, or `END`. */
  current: string;
  onPick: (place: string) => void;
  onReorder: (ids: string[]) => void;
  pictures: LessonPictures;
  /** The places something is missing in, once someone tried to publish. */
  problems: ReadonlySet<string>;
  screens: readonly DraftScreen[];
}) {
  const t = useExtracted();
  const toName = useScreenName();

  const names = new Map(screens.map((screen, index) => [screen.id, toName(screen, index + 1)]));

  return (
    <nav aria-label={t("Screens")}>
      <HorizontalScroll
        className="-mx-(--page-gutter) [--scroll-inset:var(--page-gutter)]"
        labels={{ left: t("Scroll left"), right: t("Scroll right") }}
      >
        <div className="flex w-max items-center gap-2 px-(--page-gutter) py-1">
          <SortableList
            items={screens.map(({ id }) => ({ id, label: names.get(id) ?? "" }))}
            label={t("Screens")}
            onReorder={onReorder}
            renderItem={({ id, label }) => {
              const screen = screens.find((row) => row.id === id);

              return (
                screen && (
                  <Tile
                    hasProblem={problems.has(id)}
                    isCurrent={id === current}
                    name={label}
                    onPick={() => onPick(id)}
                  >
                    <TilePicture pictures={pictures} screen={screen} />
                  </Tile>
                )
              );
            }}
            variant="strip"
          />
          {add}
          {screens.length > 0 && (
            <Tile
              hasProblem={problems.has(END)}
              isCurrent={current === END}
              name={t("Where it leads")}
              onPick={() => onPick(END)}
            >
              <SquareArrowOutUpRightIcon
                aria-hidden="true"
                className="text-muted-foreground size-5"
              />
            </Tile>
          )}
        </div>
      </HorizontalScroll>
    </nav>
  );
}
