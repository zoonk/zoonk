"use client";

import { type CodeBlock, type DraftScreen } from "@zoonk/core/brands/lesson-drafts/draft-contract";
import { type DraftNumbers } from "@zoonk/core/brands/lesson-drafts/get-lesson-draft";
import { SortableList, useTileDrag } from "@zoonk/learn/_components/sortable-list";
import { placePicture } from "@zoonk/player/lesson/_utils/picture-place";
import { HorizontalScroll } from "@zoonk/ui/components/horizontal-scroll";
import { Meter, MeterFill } from "@zoonk/ui/components/meter";
import { Spinner } from "@zoonk/ui/components/spinner";
import { cn } from "@zoonk/ui/lib/utils";
import {
  ChartColumnBigIcon,
  CircleHelpIcon,
  CodeXmlIcon,
  ColumnsIcon,
  ImageIcon,
  ImagePlusIcon,
  ImagesIcon,
  ListTreeIcon,
  type LucideIcon,
  PlayIcon,
  PointerIcon,
  SquareArrowOutUpRightIcon,
  SquareTerminalIcon,
  Table2Icon,
  TextIcon,
} from "lucide-react";
import { useExtracted, useFormatter } from "next-intl";
import { useEffect, useRef } from "react";
import { WHOLE } from "./areas";
import { type LessonPictures } from "./use-pictures";
import { useScreenName } from "./use-screen-words";

export const END = "end";

const TILE_CLASS =
  "bg-muted/40 focus-visible:ring-ring/50 relative flex h-16 w-13 items-center justify-center overflow-hidden rounded-lg border ring-offset-background ring-offset-2 outline-none focus-visible:ring-3 aria-[current]:border-transparent aria-[current]:ring-foreground aria-[current]:ring-2";

const ICONS: Record<DraftScreen["type"], LucideIcon> = {
  bars: ChartColumnBigIcon,
  code: CodeXmlIcon,
  compare: ColumnsIcon,
  picture: ImageIcon,
  sort: ListTreeIcon,
  try: CircleHelpIcon,
  which: ImagesIcon,
  words: TextIcon,
};

/** For a screen with one kind of thing on it. */
const BLOCK_ICONS: Record<CodeBlock["type"], LucideIcon> = {
  file: CodeXmlIcon,
  table: Table2Icon,
  terminal: SquareTerminalIcon,
};

function lacksPicture(screen: DraftScreen): boolean {
  if (screen.type === "picture") {
    return !screen.pictureId && !screen.place;
  }

  return screen.type === "which" && screen.options.some(({ pictureId }) => !pictureId);
}

function TilePicture({ pictures, screen }: { pictures: LessonPictures; screen: DraftScreen }) {
  const [kind, ...others] = new Set(
    screen.type === "code" ? screen.blocks.map(({ type }) => type) : [],
  );

  const Icon = (kind && others.length === 0 && BLOCK_ICONS[kind]) || ICONS[screen.type];

  if (screen.type !== "picture") {
    return <Icon aria-hidden="true" className="text-muted-foreground size-5" />;
  }

  const { isSending, picture } = pictures.at(screen.id, screen.pictureId);

  if (!picture) {
    const Empty = screen.place ? PointerIcon : ImagePlusIcon;

    return isSending ? (
      <Spinner aria-hidden="true" />
    ) : (
      <Empty aria-hidden="true" className="text-muted-foreground size-5" />
    );
  }

  const frame = screen.frame ?? WHOLE;
  const ratio = (picture.width * frame.width) / (picture.height * frame.height);

  return (
    <>
      {/* The part people see, as large as covers the tile, from where a screen's words start. */}
      <span
        className="absolute top-0 left-0 block min-h-full min-w-full overflow-hidden"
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

type Reach = { count: number; opened: number };

function Tile({
  children,
  hasProblem,
  isWaiting = false,
  isCurrent,
  name,
  onPick,
  reach,
}: {
  children: React.ReactNode;
  hasProblem: boolean;
  isCurrent: boolean;
  /** For a picture. */
  isWaiting?: boolean;
  name: string;
  onPick: () => void;
  reach: Reach | null;
}) {
  const t = useExtracted();
  const format = useFormatter();
  const { isDragging, listeners } = useTileDrag();
  const tile = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (isCurrent) {
      tile.current?.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
  }, [isCurrent]);

  const counted = reach
    ? t({
        description:
          "A screen of a lesson, by its {name}, and how many times people got that far in it.",
        message: "{name} ({count} got here)",
        values: { count: format.number(reach.count), name },
      })
    : name;

  const waiting = isWaiting
    ? t({
        description: "A screen of a lesson, by its {name}, that has no picture yet.",
        message: "{name}, needs a picture",
        values: { name: counted },
      })
    : counted;

  const label = hasProblem ? t("{name}, not finished", { name: counted }) : waiting;

  const button = (
    <button
      aria-current={isCurrent || undefined}
      aria-label={label}
      className={cn(
        TILE_CLASS,
        "press",
        isWaiting && "border-dashed bg-transparent",
        isDragging && "shadow-md",
      )}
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

  return reach ? (
    <div className="flex w-13 flex-col gap-1.5">
      {button}
      <Meter className="h-1">
        <MeterFill
          className="bg-success"
          share={reach.opened > 0 ? reach.count / reach.opened : 0}
        />
      </Meter>
      <span
        aria-hidden="true"
        className="text-muted-foreground text-center text-xs leading-none tabular-nums"
      >
        {format.number(reach.count, { notation: "compact" })}
      </span>
    </div>
  ) : (
    button
  );
}

export function LessonStrip({
  add,
  current,
  numbers,
  onPick,
  onReorder,
  pictures,
  problems,
  screens,
}: {
  add: React.ReactNode;
  /** A screen's id, or `END`. */
  current: string;
  /** Null for a lesson nobody opened yet. */
  numbers: DraftNumbers | null;
  onPick: (place: string) => void;
  onReorder: (ids: string[]) => void;
  pictures: LessonPictures;
  problems: ReadonlySet<string>;
  screens: readonly DraftScreen[];
}) {
  const t = useExtracted();
  const toName = useScreenName();

  const names = new Map(screens.map((screen, index) => [screen.id, toName(screen, index + 1)]));

  /** A screen that isn't live yet has nothing to count. */
  const toReach = (count: number | undefined): Reach | null =>
    numbers && count !== undefined ? { count, opened: numbers.opened } : null;

  return (
    <nav aria-label={t("Screens")}>
      <HorizontalScroll
        className="[--scroll-inset:var(--page-gutter)]"
        labels={{ left: t("Scroll left"), right: t("Scroll right") }}
      >
        <div className="flex w-max items-start gap-2 px-(--scroll-inset)">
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
                    isWaiting={lacksPicture(screen)}
                    name={label}
                    onPick={() => onPick(id)}
                    reach={toReach(numbers?.reached[id])}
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
              reach={toReach(numbers?.wentOn)}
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
