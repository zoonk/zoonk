"use client";

import { Button } from "@zoonk/ui/components/button";
import {
  Dialog,
  DialogClose,
  DialogDescription,
  DialogPopup,
  DialogPortal,
  DialogTitle,
} from "@zoonk/ui/components/dialog";
import { cn } from "@zoonk/ui/lib/utils";
import { MinusIcon, PlusIcon, ScanIcon, XIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type ComponentProps, type ReactNode } from "react";
import { MAX_SCALE } from "../mind-maps/_utils/pan-zoom";
import { TASK_TITLE_CLASS } from "./task-header";

const PERCENT = 100;

export function ZoomDialog({
  children,
  ...props
}: Omit<ComponentProps<typeof Dialog>, "children"> & { children: ReactNode }) {
  return (
    <Dialog {...props}>
      <DialogPortal>{children}</DialogPortal>
    </Dialog>
  );
}

export function ZoomDialogPopup({ className, ...props }: ComponentProps<typeof DialogPopup>) {
  return (
    <DialogPopup
      className={cn(
        "data-open:animate-in data-open:fade-in data-closed:animate-out data-closed:fade-out fixed inset-0 z-50 flex flex-col duration-150 motion-reduce:animate-none",
        className,
      )}
      {...props}
    />
  );
}

export function ZoomDialogHeader({ children }: { children: ReactNode }) {
  const t = useExtracted();

  return (
    <header className="flex items-center gap-2 px-4 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2">
      <DialogClose render={<Button edge="start" size="icon-bar" variant="ghost" />}>
        <XIcon aria-hidden="true" />
        <span className="sr-only">{t("Close")}</span>
      </DialogClose>
      {children}
    </header>
  );
}

export function ZoomDialogTitle({ children }: { children: ReactNode }) {
  return (
    <DialogTitle
      className={cn("line-clamp-2 min-w-0 flex-1 text-center text-balance", TASK_TITLE_CLASS)}
    >
      {children}
    </DialogTitle>
  );
}

export function ZoomDialogDescription({
  children,
  zoomable = true,
}: {
  children?: ReactNode;
  zoomable?: boolean;
}) {
  const t = useExtracted();

  return (
    <DialogDescription className="sr-only">
      {children}
      {zoomable && (
        <> {t("Pinch, scroll or use + and - to zoom; drag or use the arrows to move.")}</>
      )}
    </DialogDescription>
  );
}

export function ZoomDialogControls({
  onFit,
  onZoomIn,
  onZoomOut,
  scale,
}: {
  onFit: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  scale: number;
}) {
  const t = useExtracted();

  return (
    <div className="flex items-center justify-center gap-2 px-4 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
      <Button disabled={scale <= 1} onClick={onZoomOut} size="icon-bar" variant="outline">
        <MinusIcon aria-hidden="true" />
        <span className="sr-only">{t("Zoom out")}</span>
      </Button>

      <Button
        aria-label={t("Fit to screen")}
        disabled={scale <= 1}
        onClick={onFit}
        size="bar"
        variant="outline"
      >
        <ScanIcon aria-hidden="true" data-icon="inline-start" />
        <span aria-hidden="true" className="font-mono text-xs tabular-nums">
          {Math.round(scale * PERCENT)}%
        </span>
      </Button>

      <Button disabled={scale >= MAX_SCALE} onClick={onZoomIn} size="icon-bar" variant="outline">
        <PlusIcon aria-hidden="true" />
        <span className="sr-only">{t("Zoom in")}</span>
      </Button>
    </div>
  );
}
