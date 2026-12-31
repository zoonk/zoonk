"use client";

import { Drawer as DrawerPrimitive } from "@base-ui/react/drawer";
import { OVERLAY_ACTIONS_CLASS } from "@zoonk/ui/lib/overlay-actions";
import { cn, mergeRefs } from "@zoonk/ui/lib/utils";
import { PopupShortcutLayer } from "../hooks/_utils/popup-shortcut-layer";
import { OVERLAY_DIM_CLASS } from "../lib/overlay-dim";
import { observeScrollBox } from "../lib/scroll-overflow";
import { MenuOpenerNotice, useFocusAfterMenuItem } from "./_utils/menu-handoff";
import { useOpeningFocus } from "./_utils/opening-focus";
import { PanelCloseButton } from "./_utils/panel-close";
import type * as React from "react";

/** Opens a drawer from triggers outside it: it stays open when the trigger that opened it goes. */
const createDrawerHandle = DrawerPrimitive.createHandle;

type DrawerHandle<Payload> = DrawerPrimitive.Handle<Payload>;

function Drawer<Payload>({ ...props }: DrawerPrimitive.Root.Props<Payload>) {
  return <DrawerPrimitive.Root data-slot="drawer" {...props} />;
}

function DrawerTrigger<Payload>({ ...props }: DrawerPrimitive.Trigger.Props<Payload>) {
  return <DrawerPrimitive.Trigger data-slot="drawer-trigger" {...props} />;
}

function DrawerClose({ ...props }: DrawerPrimitive.Close.Props) {
  return <DrawerPrimitive.Close data-slot="drawer-close" {...props} />;
}

function DrawerPortal({ ...props }: DrawerPrimitive.Portal.Props) {
  return <DrawerPrimitive.Portal data-slot="drawer-portal" {...props} />;
}

/** Drawn for a nested overlay too, which Base UI skips, so whatever it opened from dims under it. */
function DrawerBackdrop({ className, ...props }: DrawerPrimitive.Backdrop.Props) {
  return (
    <DrawerPrimitive.Backdrop
      forceRender
      className={cn(
        "fixed inset-0 z-50 opacity-[calc(1-var(--drawer-swipe-progress))]",
        OVERLAY_DIM_CLASS,
        "transition-opacity duration-450 ease-[cubic-bezier(0.32,0.72,0,1)]",
        "data-swiping:duration-0",
        "data-ending-style:opacity-0 data-starting-style:opacity-0",
        "data-ending-style:duration-[calc(var(--drawer-swipe-strength)*400ms)]",
        className,
      )}
      data-slot="drawer-backdrop"
      {...props}
    />
  );
}

/**
 * A sheet docked at the bottom on a phone, where it also closes with a swipe down. From `sm` it is
 * a centered dialog, like `Dialog`: a pointer has no use for a grab handle, and a docked box puts
 * a short form far from where the learner was looking. Base UI needs the Viewport wrapper for
 * swipe gestures. Its keyboard provider measures an on-screen keyboard while a field has focus, and
 * the viewport ends where the keyboard starts, so the sheet or dialog sits above it and gives up
 * height rather than going under it.
 */
function DrawerPopup({
  className,
  children,
  finalFocus,
  initialFocus,
  opensOnField = true,
  ref,
  ...props
}: React.ComponentProps<typeof DrawerPrimitive.Popup> & {
  /** False for a panel opened to show something first, whose field comes second (a saved conversation over its composer). */
  opensOnField?: boolean;
}) {
  const handoff = useFocusAfterMenuItem(finalFocus);
  const opening = useOpeningFocus<HTMLDivElement>({ initialFocus, opensOnField });

  return (
    <DrawerPrimitive.VirtualKeyboardProvider>
      <DrawerPortal>
        <DrawerBackdrop />
        <DrawerPrimitive.Viewport
          className={cn(
            "fixed inset-0 z-50 flex flex-col items-center justify-end pt-[max(1rem,env(safe-area-inset-top))] pb-(--drawer-keyboard-inset)",
            "sm:justify-center sm:pb-[calc(var(--drawer-keyboard-inset,0px)+1rem)]",
          )}
          data-slot="drawer-viewport"
        >
          <DrawerPrimitive.Popup
            className={cn(
              "bg-background flex max-h-[80dvh] min-h-0 w-full flex-col rounded-t-2xl border-t outline-none sm:max-w-lg sm:rounded-2xl sm:border",
              "transform-[translateY(var(--drawer-swipe-movement-y))]",
              "transition-transform duration-450 ease-[cubic-bezier(0.32,0.72,0,1)]",
              "data-swiping:duration-0 data-swiping:select-none",
              "data-ending-style:transform-[translateY(calc(100%+2px))]",
              "data-starting-style:transform-[translateY(calc(100%+2px))]",
              "data-ending-style:duration-[calc(var(--drawer-swipe-strength)*400ms)]",
              "sm:transition-[opacity,scale] sm:duration-100 sm:data-ending-style:duration-100",
              "sm:data-ending-style:transform-none sm:data-starting-style:transform-none",
              "sm:data-ending-style:scale-95 sm:data-ending-style:opacity-0",
              "sm:data-starting-style:scale-95 sm:data-starting-style:opacity-0",
              className,
            )}
            data-slot="drawer-popup"
            {...props}
            finalFocus={handoff.finalFocus}
            initialFocus={opening.initialFocus}
            ref={mergeRefs(opening.ref, ref)}
          >
            <div
              className="bg-foreground/20 contrast-more:bg-foreground/50 mx-auto mt-3 h-1 w-10 shrink-0 rounded-full sm:hidden"
              data-slot="drawer-handle"
            />
            <MenuOpenerNotice onOpen={handoff.onOpen} />
            <PopupShortcutLayer value>{children}</PopupShortcutLayer>
          </DrawerPrimitive.Popup>
        </DrawerPrimitive.Viewport>
      </DrawerPortal>
    </DrawerPrimitive.VirtualKeyboardProvider>
  );
}

// A scroll timeline can keep its last frame when a resize makes the whole list fit.
function watchDrawerEdges(box: HTMLDivElement | null) {
  if (!box) {
    return;
  }

  const update = () => {
    const remaining = box.scrollHeight - box.clientHeight - Math.max(0, box.scrollTop);
    // With only the padding out of sight, the last row is whole, and fading it would hide it.
    const padding = Number(getComputedStyle(box).paddingBottom.replace("px", ""));
    box.toggleAttribute("data-scrolled", box.scrollTop > 0.5);
    box.toggleAttribute("data-more-below", remaining > padding + 0.5);
  };

  box.addEventListener("scroll", update, { passive: true });
  const stop = observeScrollBox({ box, check: update });

  return () => {
    stop();
    box.removeEventListener("scroll", update);
  };
}

function DrawerContent({ className, ref, ...props }: DrawerPrimitive.Content.Props) {
  return (
    <DrawerPrimitive.Content
      className={cn(
        "data-scrolled:border-t-border overflow-y-auto border-t border-t-transparent px-6 pb-6",
        "[&:has(+[data-slot=drawer-footer])]:scroll-footer-edge [&:has(+[data-slot=drawer-footer])]:pb-2",
        className,
      )}
      data-slot="drawer-content"
      {...props}
      ref={mergeRefs(watchDrawerEdges, ref)}
    />
  );
}

/** A sheet's ✕, for the one sheet that draws no header. */
function DrawerCloseButton({ label }: { label: string }) {
  return (
    <DrawerPrimitive.Close data-slot="drawer-close" render={<PanelCloseButton label={label} />} />
  );
}

/**
 * A sheet's title (and its one line under it) with the ✕ that closes it, so no sheet depends on a
 * swipe, Esc or a press outside. The ✕ is a dialog's, at its size.
 */
function DrawerHeader({
  children,
  className,
  closeLabel,
  ...props
}: React.ComponentProps<"div"> & { closeLabel: string }) {
  return (
    <div
      className={cn("flex items-start justify-between gap-3 px-6 pt-4 pb-2 sm:pt-6", className)}
      data-slot="drawer-header"
      {...props}
    >
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">{children}</div>

      <DrawerCloseButton label={closeLabel} />
    </div>
  );
}

/**
 * A sheet's foot, held under its content while that scrolls: one line that says what the actions
 * will do (`note`), then the actions. Its edge is the content's, drawn only while something scrolls
 * under it.
 */
function DrawerFooter({
  children,
  className,
  note,
  ...props
}: React.ComponentProps<"div"> & { note?: React.ReactNode }) {
  return (
    <div
      className={cn("flex shrink-0 flex-col gap-3 px-6 pt-4 pb-6", className)}
      data-slot="drawer-footer"
      {...props}
    >
      {note}
      {children && <div className={OVERLAY_ACTIONS_CLASS}>{children}</div>}
    </div>
  );
}

function DrawerTitle({ className, ...props }: DrawerPrimitive.Title.Props) {
  return (
    <DrawerPrimitive.Title
      className={cn("text-foreground text-lg leading-tight font-semibold text-balance", className)}
      data-slot="drawer-title"
      {...props}
    />
  );
}

function DrawerDescription({ className, ...props }: DrawerPrimitive.Description.Props) {
  return (
    <DrawerPrimitive.Description
      className={cn("text-muted-foreground text-sm", className)}
      data-slot="drawer-description"
      {...props}
    />
  );
}

export {
  Drawer,
  DrawerClose,
  DrawerCloseButton,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  type DrawerHandle,
  DrawerHeader,
  DrawerPopup,
  DrawerTitle,
  DrawerTrigger,
  createDrawerHandle,
};
