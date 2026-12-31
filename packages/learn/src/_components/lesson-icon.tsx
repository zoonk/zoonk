import { type LessonIcon } from "@zoonk/core/library/icons/lesson-icon-contract";
import { cn } from "@zoonk/ui/lib/utils";
import { createContext, use, useId } from "react";

const SMALL_WIDTH = 96;
const LARGE_WIDTH = 256;

type IconProps = { className?: string; icon: LessonIcon; size: number };

/**
 * Decorative: the words beside an icon always say what it shows, so screen readers skip it. `sizes`
 * is for one drawn smaller on some screens, which can load the small file there.
 */
export function LessonIconImage({
  className,
  icon,
  size,
  sizes = `${String(size)}px`,
}: IconProps & { sizes?: string }) {
  return (
    // oxlint-disable-next-line next/no-img-element -- Icons are stored at both sizes already; srcSet picks one without the optimizer.
    <img
      alt=""
      aria-hidden="true"
      className={cn("pointer-events-none shrink-0 select-none", className)}
      data-slot="lesson-icon"
      decoding="async"
      draggable={false}
      height={size}
      sizes={sizes}
      src={icon.smallUrl}
      srcSet={`${icon.smallUrl} ${String(SMALL_WIDTH)}w, ${icon.url} ${String(LARGE_WIDTH)}w`}
      width={size}
    />
  );
}

/** One channel of the picture as gray, by its row of the color matrix. */
const CHANNELS = {
  blue: "0 0 1 0 0 0 0 1 0 0 0 0 1 0 0 0 0 0 1 0",
  green: "0 1 0 0 0 0 1 0 0 0 0 1 0 0 0 0 0 0 1 0",
  red: "1 0 0 0 0 1 0 0 0 0 1 0 0 0 0 0 0 0 1 0",
} as const;

/** Ink is dark in every channel and every fill is bright in one, so what's dark in its brightest is the line. */
const INK_FROM_BRIGHTEST = {
  large: "0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 -3.2 0 0 1.9 0",
  small: "0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 -2.4 0 0 1.6 0",
} as const;

type DrawingSize = keyof typeof INK_FROM_BRIGHTEST;

function LineFilter({ id, size }: { id: string; size: DrawingSize }) {
  return (
    <filter colorInterpolationFilters="sRGB" height="1" id={id} width="1" x="0" y="0">
      <feColorMatrix in="SourceGraphic" result="red" values={CHANNELS.red} />
      <feColorMatrix in="SourceGraphic" result="green" values={CHANNELS.green} />
      <feColorMatrix in="SourceGraphic" result="blue" values={CHANNELS.blue} />
      <feBlend in="red" in2="green" mode="lighten" result="red-green" />
      <feBlend in="red-green" in2="blue" mode="lighten" />
      <feColorMatrix result="ink" values={INK_FROM_BRIGHTEST[size]} />
      <feFlood floodColor="currentColor" />
      <feComposite in2="ink" operator="in" />
    </filter>
  );
}

/** The filter a long list's small drawings share, so each doesn't carry a copy. */
const SharedLineFilter = createContext<string | null>(null);

function useFilterId() {
  return `line-${useId().replaceAll(/[^\w-]/gu, "")}`;
}

/** Around a long list of small line drawings, whose ink is the text color where this sits. */
export function LineDrawings({ children }: { children: React.ReactNode }) {
  const id = useFilterId();

  return (
    <SharedLineFilter value={id}>
      <svg aria-hidden="true" className="absolute" focusable="false" height="0" width="0">
        <LineFilter id={id} size="small" />
      </svg>
      {children}
    </SharedLineFilter>
  );
}

/**
 * The same picture as a line drawing in the text color. A browser filters a picture after shrinking
 * it, when each line has already mixed with the fill beside it; reading the brightest channel keeps
 * those lines whole at a row's size. The filter comes before its picture in the page, so the colored
 * one never shows first.
 */
export function LessonIconDrawing({ className, icon, size }: IconProps) {
  const isLarge = size > SMALL_WIDTH / 2;
  const ownId = useFilterId();
  const sharedId = use(SharedLineFilter);
  const id = isLarge || !sharedId ? ownId : sharedId;

  return (
    <svg
      aria-hidden="true"
      className={cn("pointer-events-none shrink-0 select-none", className)}
      data-slot="lesson-icon-drawing"
      focusable="false"
      height={size}
      viewBox={`0 0 ${LARGE_WIDTH} ${LARGE_WIDTH}`}
      width={size}
    >
      {id === ownId && <LineFilter id={id} size={isLarge ? "large" : "small"} />}
      <image
        filter={`url(#${id})`}
        height={LARGE_WIDTH}
        href={isLarge ? icon.url : icon.smallUrl}
        width={LARGE_WIDTH}
      />
    </svg>
  );
}
