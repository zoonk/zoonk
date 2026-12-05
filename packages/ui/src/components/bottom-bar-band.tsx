"use client";

import { findPinnedTop } from "@zoonk/ui/lib/pinned-top";
import { cn } from "@zoonk/ui/lib/utils";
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
 * bar's corner (`--bottom-bar-corner`) would reach into it. It never takes more than half the
 * screen, nor more than the room the frame's pinned top leaves over the buttons and the note
 * (`--bottom-bar-band-room`, from `useBandRoom`): past that it scrolls, fading where more waits
 * below, so a short screen keeps its question and the buttons, and large text never slides the
 * verdict's own line under the top bar. Where even its first lines don't fit (320px at 300% text,
 * where the buttons fill the screen), it keeps those, and the bar reaches under the top bar.
 */
const BAND_CLASS = cn(
  "@[70rem]/bottom-bar:py-frame supports-[animation-timeline:scroll()]:scroll-fade-b pointer-events-auto max-h-[max(4rem,min(50dvh,var(--bottom-bar-band-room,50dvh)))] w-full overflow-y-auto overscroll-contain pt-4",
  "max-w-[calc(var(--page-measure,100%)+2*var(--page-gutter))] px-(--page-gutter) @[70rem]/bottom-bar:pe-[max(var(--page-gutter),calc(var(--bottom-bar-corner)-100cqw+min(100cqw,var(--page-measure,100cqw)+2*var(--page-gutter))))]",
  "in-data-[column=task]:max-w-column in-data-[column=task]:mx-auto in-data-[column=task]:px-4 in-data-[column=task]:@[70rem]/bottom-bar:pe-[max(1rem,calc(var(--bottom-bar-corner)-(100cqw-var(--container-column))/2))]",
);

/**
 * The bar's rise: the band's room opens from nothing in the time of a press's answer, so the screen
 * above gets shorter instead of jumping. With reduced motion it's there at once.
 */
const BAND_RISE_CLASS =
  "transition-[grid-template-rows] duration-base ease-out motion-reduce:transition-none starting:grid-rows-[0fr]";

type Placed = { arrives: boolean; tone: BottomBarTone };

type Slot = {
  host: HTMLElement | null;
  place: (placed: Placed | null) => void;
  setHost: (host: HTMLElement | null) => void;
};

const SlotContext = createContext<Slot | null>(null);
const PlacedContext = createContext<Placed | null>(null);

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
  return (
    <div className="min-h-0 overflow-y-clip">
      <div className={BAND_CLASS}>{children}</div>
    </div>
  );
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

      if (height > last.height) {
        getScroller(bar)?.scrollBy({ top: height - last.height });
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
 * bar's own rows, which rest where the bar is pinned, less the note drawn over the bar.
 */
function measureBandRoom({ bar, band }: { bar: HTMLElement; band: HTMLElement }): number {
  const top = findPinnedTop(bar)?.getBoundingClientRect().bottom ?? 0;
  const note = bar.querySelector("[data-slot='bottom-bar-note']")?.getBoundingClientRect().height;
  const box = bar.getBoundingClientRect();
  const rows = box.height - band.getBoundingClientRect().height;

  return box.bottom - rows - Math.max(top, 0) - (note ?? 0);
}

function useBandRoom(band: React.RefObject<HTMLDivElement | null>) {
  useLayoutEffect(() => {
    const element = band.current;
    const bar = element?.closest<HTMLElement>("[data-slot='bottom-bar']");

    if (!element || !bar) {
      return;
    }

    const measure = () => {
      const room = measureBandRoom({ band: element, bar });
      element.style.setProperty("--bottom-bar-band-room", `${Math.floor(room)}px`);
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
  tone,
  ...props
}: React.ComponentProps<"div"> & { tone?: BottomBarTone }) {
  const shown = tone ?? use(PlacedContext)?.tone;

  return (
    <div
      className={cn(className, shown && TONE_CLASS[shown])}
      data-slot="bottom-bar"
      data-tone={shown}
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
        "pointer-events-none z-10 col-start-1 row-start-1 grid grid-rows-[1fr] empty:hidden",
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
