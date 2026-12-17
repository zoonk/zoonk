"use client";

import { Link } from "@/i18n/navigation";
import { type getCourseStartHref } from "@/lib/public/public-hrefs";
import { BottomBar } from "@zoonk/ui/components/bottom-bar";
import { buttonVariants } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { type ReactNode, useEffect, useRef, useSyncExternalStore } from "react";

type StartPosition = "floating" | "page" | "repeat";
type MarkState = { isAbove: boolean; isOnScreen: boolean; repeat: boolean };
type StartDestination = { href: ReturnType<typeof getCourseStartHref>; label: string };

const marks = new Map<Element, MarkState>();
const listeners = new Set<() => void>();

const destinations: StartDestination[] = [];

let observer: IntersectionObserver | null = null;
let headerHeight = 0;
let position: StartPosition = "page";

function readPosition(): StartPosition {
  const states = [...marks.values()];

  if (
    !states.some((state) => state.isAbove) ||
    states.some((state) => state.isOnScreen && !state.repeat)
  ) {
    return "page";
  }

  return states.some((state) => state.isOnScreen) ? "repeat" : "floating";
}

function update() {
  const next = readPosition();

  if (next !== position) {
    position = next;
    listeners.forEach((listener) => listener());
  }
}

function getObserver(): IntersectionObserver {
  observer ??= new IntersectionObserver(
    (entries) => {
      entries.forEach(({ boundingClientRect, isIntersecting, target }) => {
        const state = marks.get(target);

        if (state) {
          marks.set(target, {
            // A control hidden for this reader has an empty box at the page's origin, which isn't "above".
            isAbove: boundingClientRect.height > 0 && boundingClientRect.bottom <= headerHeight,
            isOnScreen: isIntersecting,
            repeat: state.repeat,
          });
        }
      });

      update();
    },
    { rootMargin: `-${headerHeight}px 0px 0px` },
  );

  return observer;
}

function setHeaderHeight(height: number) {
  if (height === headerHeight) {
    return;
  }

  headerHeight = height;
  observer?.disconnect();
  observer = null;
  marks.forEach((_, element) => getObserver().observe(element));
}

/** A start behind the sticky header is already out of sight. */
export function observeStartHeader(header: HTMLElement) {
  const size = new ResizeObserver(() => setHeaderHeight(header.offsetHeight));
  size.observe(header);

  return () => {
    size.disconnect();
    setHeaderHeight(0);
  };
}

function mark(element: Element, repeat: boolean): () => void {
  // On screen until measured, so a floating start never shows over a control that just arrived.
  marks.set(element, { isAbove: false, isOnScreen: true, repeat });
  getObserver().observe(element);
  update();

  return () => {
    getObserver().unobserve(element);
    marks.delete(element);
    update();
  };
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function readDestination(): StartDestination | null {
  return destinations[0] ?? null;
}

/** Tells the floating start where the page's own goes (a course or its chapter), so both open the same thing. */
export function PageStartDestination({ href, label }: StartDestination) {
  useEffect(() => {
    const destination = { href, label };
    destinations.push(destination);
    listeners.forEach((listener) => listener());

    return () => {
      destinations.splice(destinations.indexOf(destination), 1);
      listeners.forEach((listener) => listener());
    };
  }, [href, label]);

  return null;
}

/** The floating copy of the page's start: where the page's own goes, or a new goal when the page names none. */
export function FloatingStartLink({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  const destination = useSyncExternalStore(subscribe, readDestination, () => null);

  const isShown = useSyncExternalStore(
    subscribe,
    () => position === "floating",
    () => false,
  );

  // Hidden, it would have every visitor download the app's page and styles before they scroll.
  return (
    <Link className={className} href={destination?.href ?? "/start"} prefetch={isShown}>
      {destination?.label ?? children}
    </Link>
  );
}

/**
 * Marks the element it sits in as a place the floating start button stays away from: one of the
 * page's own start controls, or the footer it would cover.
 */
export function PageStartMark({ repeat = false }: { repeat?: boolean }) {
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const target = ref.current?.closest("button, a") ?? ref.current?.parentElement;
    return target ? mark(target, repeat) : undefined;
  }, [repeat]);

  return <span hidden ref={ref} />;
}

/**
 * For a page whose own start comes only at its end, such as a shared certificate: a start already
 * behind the header, so the header's and the phone's copies show until the page's own is in view.
 */
export function PageStartPassed() {
  return (
    <span aria-hidden="true" className="pointer-events-none fixed top-0 left-0 size-px">
      <PageStartMark />
    </span>
  );
}

/** A second start link in the page takes the fill only while the goal box is out of view. */
export function RepeatedStartLink({
  children,
  className,
}: {
  children: ReactNode;
  className: string;
}) {
  const primary = useSyncExternalStore(
    subscribe,
    () => position === "repeat",
    () => false,
  );

  const variant = primary ? "default" : "outline";

  return (
    <Link className={cn(buttonVariants({ size: "lg", variant }), className)} href="/start">
      <PageStartMark repeat />
      {children}
    </Link>
  );
}

/**
 * Shows its start button once the page's own has scrolled away, so the action is never on screen
 * twice. It keeps its room while hidden, so nothing beside it moves when it shows, unless the place
 * it sits grows into empty space (`keepRoom={false}`).
 */
export function ShownWhenStartAway({
  children,
  className,
  keepRoom = true,
}: {
  children: ReactNode;
  className?: string;
  keepRoom?: boolean;
}) {
  const isShown = useSyncExternalStore(
    subscribe,
    () => position === "floating",
    () => false,
  );

  return (
    <div
      aria-hidden={!isShown}
      className={cn(
        "transition-opacity duration-150 ease-out motion-reduce:transition-none",
        isShown ? "opacity-100" : "pointer-events-none opacity-0",
        !keepRoom && (isShown ? "starting:opacity-0" : "hidden"),
        className,
      )}
      inert={!isShown}
    >
      {children}
    </div>
  );
}

/**
 * The shared bottom bar, out of the page's flow: it shows only after a scroll, so a bar in the flow
 * would leave an empty band at the page's end. `className` hides it from the width where the page's
 * bar or sidebar holds the button; `rowClassName` gives its row the frame's column.
 */
export function StickyStartBar({
  children,
  className,
  rowClassName,
}: {
  children: ReactNode;
  className?: string;
  rowClassName?: string;
}) {
  return (
    <ShownWhenStartAway
      className={cn(
        "fixed inset-x-0 bottom-0 z-30 px-(--page-gutter) [--page-bottom:0px] [--page-dock:0px] [--page-gutter:--spacing(4)]",
        className,
      )}
    >
      <BottomBar className={rowClassName}>{children}</BottomBar>
    </ShownWhenStartAway>
  );
}
