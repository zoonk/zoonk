"use client";

import { LineMarker } from "@zoonk/ui/components/line-marker";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { PageSectionDetail, PageSectionHeader, PageSectionTitle } from "./page";
import { DoneMark } from "./status-mark";

/** Both marks are drawn, so a press made before the page hydrates shows the state it asks for. */
function CheckMark({ checked }: { checked: boolean }) {
  return (
    <LineMarker aria-hidden="true">
      <span className="flex size-4 items-center justify-center">
        <DoneMark
          className={cn(
            !checked && "hidden",
            "in-data-[held=checked]:block in-data-[held=unchecked]:hidden",
          )}
        />
        <span
          className={cn(
            "ring-foreground/30 size-2.5 rounded-full ring-[1.5px] ring-inset",
            checked && "hidden",
            "in-data-[held=checked]:hidden in-data-[held=unchecked]:block",
          )}
        />
      </span>
    </LineMarker>
  );
}

/** Nothing is saved: it's a calm reminder, never a test. */
export function Checklist<Item extends string>({
  items,
  label,
  title,
}: {
  items: readonly Item[];
  label: (item: Item) => React.ReactNode;
  title: string;
}) {
  const t = useExtracted();
  const titleId = useId();
  const [done, setDone] = useState<ReadonlySet<Item>>(new Set());

  if (items.length === 0) {
    return null;
  }

  function toggle(item: Item) {
    setDone((current) => {
      const next = new Set(current);

      if (!next.delete(item)) {
        next.add(item);
      }

      return next;
    });
  }

  return (
    <section aria-labelledby={titleId} className="flex flex-col gap-3">
      <PageSectionHeader>
        <PageSectionTitle id={titleId}>{title}</PageSectionTitle>
        <PageSectionDetail aria-live="polite">
          {t("{done} of {total}", { done: String(done.size), total: String(items.length) })}
        </PageSectionDetail>
      </PageSectionHeader>

      <ul className="flex flex-col [&>li+li]:border-t">
        {items.map((item) => {
          const checked = done.has(item);

          return (
            <li key={item}>
              <button
                aria-pressed={checked}
                className={cn(
                  "focus-visible:ring-ring/50 hover:before:bg-muted/70 data-[held=checked]:text-muted-foreground data-[held=unchecked]:text-foreground before:-inset-x-bleed relative isolate flex min-h-11 w-full items-start gap-3 py-2.75 text-left text-sm outline-none before:absolute before:inset-y-0.5 before:-z-10 before:rounded-lg focus-visible:ring-[3px]",
                  checked && "text-muted-foreground",
                )}
                onClick={() => toggle(item)}
                type="button"
              >
                <CheckMark checked={checked} />
                <span className="min-w-0">{label(item)}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
