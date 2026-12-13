"use client";

import { Tooltip, TooltipContent, TooltipTrigger } from "@zoonk/ui/components/tooltip";

export function StatsTitle({ title, help }: { title: string; help?: string }) {
  if (!help) {
    return <span className="text-balance">{title}</span>;
  }

  // Tap-size checks measure the button's own box, never `hit-area`'s pseudo-element, so the padding
  // makes the box 24 px tall and the matching negative margin keeps the label where it was.
  return (
    <Tooltip>
      <TooltipTrigger className="decoration-muted-foreground/50 hit-area relative -my-1 cursor-help py-1 text-left text-balance uppercase decoration-dotted underline-offset-4 hover:underline">
        {title}
      </TooltipTrigger>
      <TooltipContent>{help}</TooltipContent>
    </Tooltip>
  );
}
