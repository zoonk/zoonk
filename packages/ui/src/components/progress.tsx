"use client";

import { Progress as ProgressPrimitive } from "@base-ui/react/progress";
import { cn } from "@zoonk/ui/lib/utils";
import { getFormattingLocale } from "@zoonk/utils/locale";

/**
 * Base UI formats `aria-valuetext` with the runtime's locale, so the server ("0%") and a German
 * browser ("0 %") disagree and hydration fails. Every bar takes the app's locale instead.
 */
type ProgressRootProps = ProgressPrimitive.Root.Props & { locale: string };

function ProgressTrack({ className, ...props }: ProgressPrimitive.Track.Props) {
  return (
    <ProgressPrimitive.Track
      className={cn(
        "bg-muted relative flex h-3 w-full items-center overflow-x-hidden rounded-lg forced-color-adjust-none",
        className,
      )}
      data-slot="progress-track"
      {...props}
    />
  );
}

function ProgressIndicator({ className, ...props }: ProgressPrimitive.Indicator.Props) {
  return (
    <ProgressPrimitive.Indicator
      className={cn("bg-progress h-full transition-[width]", className)}
      data-slot="progress-indicator"
      {...props}
    />
  );
}

function ProgressRoot({ className, locale, ...props }: ProgressRootProps) {
  return (
    <ProgressPrimitive.Root
      className={cn("flex flex-wrap gap-3", className)}
      data-slot="progress-root"
      locale={getFormattingLocale(locale)}
      {...props}
    />
  );
}

export { ProgressIndicator, ProgressRoot, ProgressTrack, type ProgressRootProps };
