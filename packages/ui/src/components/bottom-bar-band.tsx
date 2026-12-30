"use client";

import { usePageCover } from "@zoonk/ui/hooks/use-page-cover";
import { findPinnedTop } from "@zoonk/ui/lib/pinned-top";
import { cn, mergeRefs } from "@zoonk/ui/lib/utils";
import { createContext, use, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";

export type BottomBarTone = "almost" | "neutral" | "right" | "wrong";

/** A verdict's tint over the page, so what scrolls under the bar never shows through it. */
const TONE_CLASS: Readonly<Record<BottomBarTone, string>> = {
  almost: "border-warning border-t-3 bg-[color-mix(in_srgb,var(--warning)_18%,var(--background))]",
  neutral: "border-muted-foreground/60 bg-muted border-t-3",
  right: "border-success border-t-3 bg-[color-mix(in_srgb,var(--success)_15%,var(--background))]",
  wrong:
    "border-destructive border-t-3 bg-[color-mix(in_srgb,var(--destructive)_12%,var(--background))]",
};

/**
 * The band's column is the screen's own, so what the band says starts on the question's edge at
 * every width: the page's measure and gutter, or a task's column (`max-w-column` with its 16px
 * sides) under a bar marked `data-column="task"`. Beside the buttons its end gives way where the
 * bar's corner (`--bottom-bar-corner`) would reach into it.
 */
const BAND_COLUMN_CLASS = cn(
  "pointer-events-auto w-full",
  "max-w-[calc(var(--page-measure,100%)+2*var(--page-gutter))] px-(--page-gutter) @[70rem]/bottom-bar:pe-[max(var(--page-gutter),calc(var(--bottom-bar-corner)-100cqw+min(100cqw,var(--page-measure,100cqw)+2*var(--page-gutter))))]",
  "in-data-[column=task]:max-w-column in-data-[column=task]:mx-auto in-data-[column=task]:px-[16px] in-data-[column=task]:@[70rem]/bottom-bar:pe-[max(1rem,calc(var(--bottom-bar-corner)-(100cqw-var(--container-column))/2))]",
);

/**
 * The band's words never take more than half the screen, nor more than the room the frame's
 * pinned top leaves over the foot, the buttons and the note (`--bottom-bar-band-room`, from
 * `useBandRoom`): past that they scroll, fading where more waits below, so a short screen keeps
 * its question and the buttons, and large text never slides the verdict's own line under the top
 * bar. Where the foot would leave the words less than their first lines (`data-cramped`), the
 * words and the foot scroll together in that room instead. Where even that is less than the first
 * lines (320px at 300% text, where the buttons fill the screen), the band keeps those, and the bar
 * reaches under the top bar.
 */
const BAND_SCROLL_CLASS = cn(
  BAND_COLUMN_CLASS,
  "@[70rem]/bottom-bar:py-frame supports-[animation-timeline:scroll()]:scroll-fade-b max-h-[max(min(4rem,20dvh),min(50dvh,var(--bottom-bar-band-room,50dvh)))] overflow-y-auto overscroll-contain pt-4 in-data-[column=task]:pt-[16px]",
  "in-data-cramped:max-h-none in-data-cramped:overflow-visible in-data-cramped:mask-none",
);

const BAND_FRAME_CLASS = cn(
  "row-span-2 min-h-full self-end",
  "in-data-cramped:supports-[animation-timeline:scroll()]:scroll-fade-b in-data-cramped:max-h-[max(min(4rem,20dvh),var(--bottom-bar-band-room))] in-data-cramped:overflow-y-auto in-data-cramped:overscroll-contain",
);

/** The band's words keep at least their first lines: the verdict's own line and a little more. */
const WORDS_FLOOR_REM = 4;

/**
 * The band is uncovered from its foot up: its words and controls sit at their final place from the
 * first frame (`BAND_FRAME_CLASS`), so a press on one as the verdict arrives is never lost to it
 * moving. It starts with room for the row that opens Explain. The empty first row takes what a bar
 * with its buttons beside the band has over that, so a verdict shorter than the buttons holds still.
 */
const BAND_RISE_CLASS =
  "grid-rows-[auto_minmax(2.5rem,1fr)] transition-[grid-template-rows] duration-base ease-out motion-reduce:transition-none starting:grid-rows-[auto_minmax(2.5rem,0fr)]";

type Placed = { arrives: boolean; tone: BottomBarTone };

type Slot = {
  host: HTMLElement | null;
  place: (placed: Placed | null) => void;
  setHost: (host: HTMLElement | null) => void;
};

const SlotContext = createContext<Slot | null>(null);
const PlacedContext = createContext<Placed | null>(null);
const FootContext = createContext<HTMLElement | null>(null);

/**
 * Around a screen whose verdict is drawn where its answer is checked, away from the bar: the bar
 * inside it takes the band a `BottomBarBand` places, and its tone.
 */
export function BottomBarBandSlot({ children }: { children: React.ReactNode }) {
  const [placed, setPlaced] = useState<Placed | null>(null);
  const [host, setHost] = useState<HTMLElement | null>(null);
  const slot = useMemo<Slot>(() => ({ host, place: setPlaced, setHost }), [host]);

  return (
    <SlotContext value={slot}>
      <PlacedContext value={placed}>{children}</PlacedContext>
    </SlotContext>
  );
}

function BandFrame({ children }: { children: React.ReactNode }) {
  const [foot, setFoot] = useState<HTMLElement | null>(null);

  return (
    <div className={BAND_FRAME_CLASS}>
      <div className={BAND_SCROLL_CLASS} data-slot="bottom-bar-band-scroll">
        <FootContext value={foot}>{children}</FootContext>
      </div>
      <div className={cn(BAND_COLUMN_CLASS, "empty:hidden")} ref={setFoot} />
    </div>
  );
}

/**
 * A button the band's words ask for, on its own line under them and outside what scrolls, so it
 * stays in reach at any text size. As tall as the bar's buttons. Without a band it stays in place.
 */
export function BottomBarBandFoot({
  children,
  ref,
}: {
  children: React.ReactNode;
  ref?: React.Ref<HTMLDivElement>;
}) {
  const foot = use(FootContext);

  const row = (
    <div
      className="keep-touch-size @[70rem]/bottom-bar:pb-frame pt-3 empty:hidden @[70rem]/bottom-bar:pt-0"
      data-slot="bottom-bar-band-foot"
      ref={ref}
    >
      {children}
    </div>
  );

  return foot ? createPortal(row, foot) : row;
}

/**
 * A verdict for the screen's bar, drawn from where the answer is checked: it keeps that place's
 * state and context, and shows in the bar's band with `tone` on the bar. Without a bar that offers
 * the slot it stays in place.
 */
export function BottomBarBand({
  arrives = false,
  children,
  tone,
}: {
  arrives?: boolean;
  children: React.ReactNode;
  tone: BottomBarTone;
}) {
  const slot = use(SlotContext);
  const place = slot?.place;

  useLayoutEffect(() => {
    place?.({ arrives, tone });
  }, [arrives, place, tone]);

  useLayoutEffect(() => () => place?.(null), [place]);

  return slot?.host ? createPortal(<BandFrame>{children}</BandFrame>, slot.host) : children;
}

function getScroller(element: Element): Element | null {
  const parent = element.parentElement;

  if (!parent) {
    return document.scrollingElement;
  }

  const { overflowY } = getComputedStyle(parent);
  return overflowY === "auto" || overflowY === "scroll" ? parent : getScroller(parent);
}

/** A marked answer, such as the sentence above a word bank, can be far from the bar. */
function findAnswer(bar: HTMLElement) {
  const anchors = getScroller(bar)?.querySelectorAll<HTMLElement>("[data-bar-anchor]");
  return anchors && [...anchors].find((anchor) => anchor.getClientRects().length);
}

function keepAnswerVisible({ bar, growth }: { bar: HTMLElement; growth: number }) {
  const scroller = getScroller(bar);
  const answer = findAnswer(bar)?.getBoundingClientRect();

  if (!answer) {
    scroller?.scrollBy({ top: growth });
    return;
  }

  if (!Object.hasOwn(bar.dataset, "tone")) {
    return;
  }

  const top = Math.max(
    0,
    findPinnedTop(bar)?.getBoundingClientRect().bottom ?? 0,
    scroller?.getBoundingClientRect().top ?? 0,
  );

  const bottom = bar.getBoundingClientRect().top;
  const offset = Math.min(answer.top - top - 8, Math.max(0, answer.bottom - bottom));

  if (offset) {
    scroller?.scrollBy({ top: offset });
  }
}

/** What the bar adds over the screen when it grows must not cover the answer the learner just gave. */
function useAnswerAboveBar() {
  const band = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const bar = band.current?.closest<HTMLElement>("[data-slot='bottom-bar']");

    if (!bar) {
      return;
    }

    const last = { height: bar.offsetHeight };

    const observer = new ResizeObserver(() => {
      const height = bar.offsetHeight;

      if (height > last.height && band.current?.childElementCount) {
        keepAnswerVisible({ bar, growth: height - last.height });
      }

      last.height = height;
    });

    observer.observe(bar);
    return () => observer.disconnect();
  }, []);

  return band;
}

/**
 * The band's room: from what the frame pins at the page's top (`PINNED_TOP_PROPS`) down to the
 * bar's buttons, which rest where the bar is pinned, less the note drawn over the bar. The words
 * get that room less the foot, unless that leaves them less than their first lines (`cramped`):
 * then the words and the foot share it.
 */
function measureBandRoom({ bar, band }: { bar: HTMLElement; band: HTMLElement }) {
  const top = findPinnedTop(bar)?.getBoundingClientRect().bottom ?? 0;
  const note = bar.querySelector("[data-slot='bottom-bar-note']")?.getBoundingClientRect().height;
  const foot = band.querySelector("[data-slot='bottom-bar-band-foot']")?.getBoundingClientRect();
  const box = bar.getBoundingClientRect();
  const rows = box.height - band.getBoundingClientRect().height;
  const room = box.bottom - rows - Math.max(top, 0) - (note ?? 0);
  const anchor = findAnswer(bar);
  const reserved = anchor ? anchor.offsetHeight + 8 : 0;
  const words = room - (foot?.height ?? 0) - reserved;
  // A computed font size is always in px.
  const rem = Number(getComputedStyle(document.documentElement).fontSize.replace("px", ""));
  const cramped = (foot?.height ?? 0) > 0 && words < WORDS_FLOOR_REM * rem;

  return { cramped, room: cramped ? room : words };
}

function useBandRoom(band: React.RefObject<HTMLDivElement | null>) {
  useLayoutEffect(() => {
    const element = band.current;
    const bar = element?.closest<HTMLElement>("[data-slot='bottom-bar']");

    if (!element || !bar) {
      return;
    }

    const measure = () => {
      const { cramped, room } = measureBandRoom({ band: element, bar });
      element.style.setProperty("--bottom-bar-band-room", `${Math.floor(room)}px`);
      element.toggleAttribute("data-cramped", cramped);
    };

    const observer = new ResizeObserver(measure);
    const watched = [bar, findPinnedTop(bar), bar.querySelector("[data-slot='bottom-bar-note']")];

    for (const box of watched) {
      if (box) {
        observer.observe(box);
      }
    }

    globalThis.addEventListener("resize", measure);
    measure();

    return () => {
      observer.disconnect();
      globalThis.removeEventListener("resize", measure);
    };
  }, [band]);
}

export function BottomBarFrame({
  className,
  ref,
  tone,
  ...props
}: React.ComponentProps<"div"> & { tone?: BottomBarTone }) {
  const shown = tone ?? use(PlacedContext)?.tone;
  const bar = useRef<HTMLDivElement>(null);
  usePageCover({ over: "[data-slot='bottom-bar-note']", property: "--bottom-bar-cover", ref: bar });

  return (
    <div
      className={cn("bottom-bar", className, shown && TONE_CLASS[shown])}
      data-slot="bottom-bar"
      data-tone={shown}
      ref={mergeRefs(bar, ref)}
      {...props}
    />
  );
}

/** Mounted while empty, as the note is, so a verdict is read once, whole, as it arrives. */
export function BottomBarBandHost({ arrives, band }: { arrives: boolean; band: React.ReactNode }) {
  const slot = use(SlotContext);
  const placed = use(PlacedContext);
  const element = useAnswerAboveBar();
  const setHost = slot?.setHost;
  useBandRoom(element);

  useLayoutEffect(() => {
    setHost?.(element.current);
    return () => setHost?.(null);
  }, [element, setHost]);

  return (
    <div
      className={cn(
        "pointer-events-none z-10 col-start-1 row-start-1 grid grid-cols-1 grid-rows-[auto_1fr] overflow-y-clip empty:hidden",
        (arrives || placed?.arrives) && BAND_RISE_CLASS,
      )}
      data-slot="bottom-bar-band"
      ref={element}
      role="status"
    >
      {band && <BandFrame>{band}</BandFrame>}
    </div>
  );
}
