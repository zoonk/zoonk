import { type LessonIcon } from "@zoonk/core/library/icons/lesson-icon-contract";
import { type CSSPropertiesWithVariables } from "@zoonk/ui/lib/css-variables";
import { cn } from "@zoonk/ui/lib/utils";
import { createContext, use, useId } from "react";

const SMALL_WIDTH = 96;
const LARGE_WIDTH = 256;

type IconProps = {
  className?: string;
  icon: LessonIcon;
  size: number;
  /** For one drawn smaller on some screens, which can load the small file there. */
  sizes?: string;
};

/** Decorative: the words beside an icon always say what it shows, so screen readers skip it. */
export function LessonIconImage({ className, icon, size, sizes = `${String(size)}px` }: IconProps) {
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

/**
 * One channel of the picture as gray, by its row of the color matrix. A green fill is bright in none,
 * so green counts double and loses its red.
 */
const CHANNELS = {
  blue: "0 0 1 0 0 0 0 1 0 0 0 0 1 0 0 0 0 0 1 0",
  green: "-1 2 0 0 0 -1 2 0 0 0 -1 2 0 0 0 0 0 0 1 0",
  red: "1 0 0 0 0 1 0 0 0 0 1 0 0 0 0 0 0 0 1 0",
} as const;

/**
 * Ink is dark in every channel and every fill is bright in one, so what's dark in its brightest is
 * the line. A browser filters a picture after shrinking it, when a small one's lines are under a
 * pixel wide and half mixed with the fill beside them, so there a paler pixel counts as ink too.
 */
const INK_FROM_BRIGHTEST = {
  large: "0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 -1.8 0 0 1.2 0",
  small: "0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 -1.3 0 0 1.1 0",
} as const;

/**
 * The text color, with none of the theme's mixed in: Safari redraws a filter only when its color is
 * written anew. It takes the text color of that moment, so a drawing sets its own, since one
 * inherited from a row may still be fading from the last theme.
 */
const INK = "color-mix(in srgb, currentColor, var(--foreground) 0%)";

function LineFilter({ id, size }: { id: string; size: keyof typeof INK_FROM_BRIGHTEST }) {
  return (
    <filter colorInterpolationFilters="sRGB" height="1" id={id} width="1" x="0" y="0">
      <feColorMatrix in="SourceGraphic" result="red" values={CHANNELS.red} />
      <feColorMatrix in="SourceGraphic" result="green" values={CHANNELS.green} />
      <feColorMatrix in="SourceGraphic" result="blue" values={CHANNELS.blue} />
      <feBlend in="red" in2="green" mode="lighten" result="red-green" />
      <feBlend in="red-green" in2="blue" mode="lighten" />
      <feColorMatrix result="ink" values={INK_FROM_BRIGHTEST[size]} />
      <feFlood floodColor={INK} />
      <feComposite in2="ink" operator="in" />
    </filter>
  );
}

/** Before its picture in the page, so the colored one never shows first. */
function LineFilters({ id }: { id: string }) {
  return (
    <svg aria-hidden="true" className="absolute" focusable="false" height="0" width="0">
      <LineFilter id={`${id}-large`} size="large" />
      <LineFilter id={`${id}-small`} size="small" />
    </svg>
  );
}

/** The filters a long list's drawings share, so each doesn't carry a copy. */
const SharedLineFilters = createContext<string | null>(null);

function useFilterId() {
  return `line-${useId().replaceAll(/[^\w-]/gu, "")}`;
}

/** Around a long list of line drawings, whose ink is the text color where this sits. */
export function LineDrawings({ children }: { children: React.ReactNode }) {
  const id = useFilterId();

  return (
    <SharedLineFilters value={id}>
      <LineFilters id={id} />
      {children}
    </SharedLineFilters>
  );
}

/**
 * The same picture as a line drawing in the text color. Its filter follows how large it's drawn,
 * which can be less than its `size`, and is on HTML: Safari shrinks an SVG's filtered image in
 * linear light, where thin lines come out too pale to count as ink.
 */
export function LessonIconDrawing({ className, ...image }: IconProps) {
  const ownId = useFilterId();
  const sharedId = use(SharedLineFilters);
  const id = sharedId ?? ownId;

  const filters: CSSPropertiesWithVariables = {
    "--large-lines": `url(#${id}-large)`,
    "--small-lines": `url(#${id}-small)`,
  };

  return (
    <span className={cn("text-foreground @container block shrink-0", className)} style={filters}>
      {!sharedId && <LineFilters id={id} />}
      <LessonIconImage
        className="size-full object-contain filter-(--small-lines) @min-[4rem]:filter-(--large-lines)"
        {...image}
      />
    </span>
  );
}

/** The same inside an SVG, such as a pattern, which can't hold HTML. */
export function LessonIconSvgDrawing({ className, icon, size }: Omit<IconProps, "sizes">) {
  const id = useFilterId();

  return (
    <g className={className}>
      <LineFilter id={id} size="large" />
      <image filter={`url(#${id})`} height={size} href={icon.url} width={size} />
    </g>
  );
}
