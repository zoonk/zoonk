"use client";

import { Toast as ToastPrimitive } from "@base-ui/react/toast";
import { FRAME_GUTTER_CLASS } from "@zoonk/ui/components/frame-gutter-class";
import { LineMarker } from "@zoonk/ui/components/line-marker";
import { cn } from "@zoonk/ui/lib/utils";
import { CircleCheckIcon, OctagonXIcon, XIcon } from "lucide-react";
import { type ReactNode } from "react";
import { Button } from "./button";

const toast = ToastPrimitive.createToastManager();
const DEFAULT_TOAST_ACTION_RENDER = <Button size="xs" variant="outline" />;
const DEFAULT_TOAST_CLOSE_RENDER = <Button size="icon-xs" variant="ghost" />;
const DEFAULT_TOAST_TITLE_RENDER = <div />;

const TOAST_CLASS =
  "group/toast bg-popover text-popover-foreground focus-visible:border-ring focus-visible:ring-ring/50 pointer-events-auto absolute right-0 bottom-0 z-[calc(1000-var(--toast-index))] h-(--height) w-full origin-bottom transform-[translateX(var(--toast-swipe-movement-x))_translateY(calc(var(--toast-swipe-movement-y)-(var(--toast-index)*var(--peek))-(var(--shrink)*var(--height))))_scale(var(--scale))] rounded-lg border shadow-[0_4px_12px_rgb(0_0_0/0.1)] will-change-transform outline-none select-none [--gap:0.75rem] [--height:var(--toast-frontmost-height,var(--toast-height))] [--offset-y:calc(var(--toast-offset-y)*-1+calc(var(--toast-index)*var(--gap)*-1)+var(--toast-swipe-movement-y))] [--peek:0.75rem] [--scale:calc(max(0,1-(var(--toast-index)*0.1)))] [--shrink:calc(1-var(--scale))] [transition:transform_500ms_cubic-bezier(0.22,1,0.36,1),opacity_500ms,height_150ms] after:absolute after:top-full after:left-0 after:h-[calc(var(--gap)+1px)] after:w-full after:content-[''] focus-visible:ring-[3px] data-expanded:h-(--toast-height) data-expanded:transform-[translateX(var(--toast-swipe-movement-x))_translateY(var(--offset-y))] data-limited:opacity-0 data-starting-style:transform-[translateY(150%)] data-ending-style:data-[swipe-direction=down]:transform-[translateY(calc(var(--toast-swipe-movement-y)+150%))] data-expanded:data-ending-style:data-[swipe-direction=down]:transform-[translateY(calc(var(--toast-swipe-movement-y)+150%))] data-ending-style:data-[swipe-direction=left]:transform-[translateX(calc(var(--toast-swipe-movement-x)-150%))_translateY(var(--offset-y))] data-expanded:data-ending-style:data-[swipe-direction=left]:transform-[translateX(calc(var(--toast-swipe-movement-x)-150%))_translateY(var(--offset-y))] data-ending-style:data-[swipe-direction=right]:transform-[translateX(calc(var(--toast-swipe-movement-x)+150%))_translateY(var(--offset-y))] data-expanded:data-ending-style:data-[swipe-direction=right]:transform-[translateX(calc(var(--toast-swipe-movement-x)+150%))_translateY(var(--offset-y))] data-ending-style:data-[swipe-direction=up]:transform-[translateY(calc(var(--toast-swipe-movement-y)-150%))] data-expanded:data-ending-style:data-[swipe-direction=up]:transform-[translateY(calc(var(--toast-swipe-movement-y)-150%))] [&[data-ending-style]:not([data-limited]):not([data-swipe-direction])]:transform-[translateY(150%)]";

/**
 * Toasts rise above a phone's tab bar and above a page's bottom bar, 12px over its top, so they never
 * cover its main action. The bar is its 44px row with the frame's gutter over and under it, so the
 * viewport takes the frame's gutter, and keeps it from the window's corner away from a bar.
 */
const TOAST_VIEWPORT_CLASS = cn(
  "pointer-events-none fixed inset-x-(--page-gutter) z-60 mx-auto w-auto max-w-[356px] outline-none sm:left-auto sm:mx-0 sm:w-full",
  FRAME_GUTTER_CLASS,
  "bottom-[calc(var(--toast-over-tabs)+max(var(--page-gutter),var(--toast-over-bar)))] [--toast-over-bar:0px] [--toast-over-tabs:0px]",
  "in-[body:has([data-slot=bottom-bar])]:[--toast-over-bar:calc(var(--page-gutter)+2.75rem+max(var(--page-gutter),env(safe-area-inset-bottom))+1px+0.75rem)]",
  "max-lg:in-[body:has([data-bottom-bar])]:[--toast-over-tabs:calc(4rem+env(safe-area-inset-bottom))]",
);

type ToastActionOptions = { label: ReactNode; onClick: () => void };

function showToast({
  action,
  title,
  type,
}: {
  action?: ToastActionOptions;
  title: ReactNode;
  type: "success" | "error";
}) {
  const id = toast.add({
    actionProps: action && {
      children: action.label,
      onClick: () => {
        toast.close(id);
        action.onClick();
      },
    },
    priority: type === "error" && !action ? "high" : "low",
    title,
    type,
  });

  return id;
}

function showSuccessToast(title: ReactNode, action?: ToastActionOptions) {
  return showToast({ action, title, type: "success" });
}

function showErrorToast(title: ReactNode, action?: ToastActionOptions) {
  return showToast({ action, title, type: "error" });
}

/** Takes a message away once its action would no longer do what it says. */
function closeToast(id: string) {
  toast.close(id);
}

function ToastViewport({ className, ...props }: ToastPrimitive.Viewport.Props) {
  return (
    <ToastPrimitive.Viewport
      className={cn(TOAST_VIEWPORT_CLASS, className)}
      data-slot="toast-viewport"
      {...props}
    />
  );
}

function Toast({ className, ...props }: ToastPrimitive.Root.Props) {
  return (
    <ToastPrimitive.Root className={cn(TOAST_CLASS, className)} data-slot="toast" {...props} />
  );
}

function ToastContent({ className, ...props }: ToastPrimitive.Content.Props) {
  return (
    <ToastPrimitive.Content
      className={cn(
        "text-compact flex h-full items-start gap-1.5 overflow-hidden p-4 leading-5 transition-opacity duration-250 ease-out data-behind:opacity-0 data-expanded:opacity-100",
        className,
      )}
      data-slot="toast-content"
      {...props}
    />
  );
}

function ToastTitle({
  className,
  render = DEFAULT_TOAST_TITLE_RENDER,
  ...props
}: ToastPrimitive.Title.Props) {
  return (
    <ToastPrimitive.Title
      className={cn("text-compact leading-5 font-medium", className)}
      data-slot="toast-title"
      render={render}
      {...props}
    />
  );
}

function ToastAction({
  className,
  render = DEFAULT_TOAST_ACTION_RENDER,
  ...props
}: ToastPrimitive.Action.Props) {
  return (
    <ToastPrimitive.Action
      className={cn("-my-0.5 shrink-0", className)}
      data-slot="toast-action"
      render={render}
      {...props}
    />
  );
}

function ToastClose({
  className,
  children,
  render = DEFAULT_TOAST_CLOSE_RENDER,
  ...props
}: ToastPrimitive.Close.Props & { "aria-label": string }) {
  return (
    <ToastPrimitive.Close
      className={cn(
        "text-muted-foreground hover:text-foreground edge -my-0.5 -me-(--edge-pull) shrink-0 after:absolute after:-inset-2 after:content-['']",
        className,
      )}
      data-slot="toast-close"
      render={render}
      {...props}
    >
      {children ?? <XIcon aria-hidden="true" />}
    </ToastPrimitive.Close>
  );
}

function ToastIcon({ type }: { type: string | undefined }) {
  return (
    <LineMarker
      className="[&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-4"
      data-slot="toast-icon"
    >
      {type === "error" ? (
        <OctagonXIcon aria-hidden="true" className="text-destructive-text" />
      ) : (
        <CircleCheckIcon aria-hidden="true" />
      )}
    </LineMarker>
  );
}

function ToastList({ closeLabel }: { closeLabel: string }) {
  const { toasts } = ToastPrimitive.useToastManager();

  return toasts.map((toastItem) => (
    <Toast key={toastItem.id} toast={toastItem}>
      <ToastContent>
        <ToastIcon type={toastItem.type} />
        <div className="min-w-0 flex-1">
          <ToastTitle />
        </div>
        <ToastAction disabled={toastItem.transitionStatus === "ending"} />
        <ToastClose aria-label={closeLabel} />
      </ToastContent>
    </Toast>
  ));
}

/** Mount it once per app. A screen reader says `label` for the place messages show and `closeLabel` for their ✕. */
function Toaster({
  closeLabel,
  label,
  ...props
}: Omit<ToastPrimitive.Provider.Props, "children" | "toastManager"> & {
  closeLabel: string;
  label: string;
}) {
  return (
    <ToastPrimitive.Provider toastManager={toast} {...props}>
      <ToastPrimitive.Portal>
        <ToastViewport aria-label={label}>
          <ToastList closeLabel={closeLabel} />
        </ToastViewport>
      </ToastPrimitive.Portal>
    </ToastPrimitive.Provider>
  );
}

export { Toaster, closeToast, showErrorToast, showSuccessToast };
