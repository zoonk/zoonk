"use client";

import { type LanguageProgressView } from "@zoonk/core/view-models/language/language-view-contract";
import { LineMarker } from "@zoonk/ui/components/line-marker";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { SectionLabel } from "../../_components/section-label";
import { DoneMark } from "../../_components/status-mark";

/** An open circle until it's earned, then a check. */
export function CanDoMark({ done }: { done: boolean }) {
  return (
    <span aria-hidden="true" className="flex size-4 shrink-0 items-center justify-center">
      {done ? (
        <DoneMark />
      ) : (
        <span className="ring-foreground/30 size-3.5 rounded-full ring-[1.5px] ring-inset" />
      )}
    </span>
  );
}

export function CanDoList({ canDo: all }: { canDo: LanguageProgressView["canDo"] }) {
  const t = useExtracted();
  const done = all.filter((item) => item.done);
  const next = all.find((item) => !item.done);

  if (done.length === 0) {
    return null;
  }

  const canDo = [...done, ...(next ? [next] : [])];

  return (
    <section aria-labelledby="language-can-do" className="flex flex-col gap-3">
      <SectionLabel id="language-can-do">{t("I can already…")}</SectionLabel>
      <ul className="flex flex-col gap-2.5 text-sm">
        {canDo.map((item) => (
          <li
            className={cn("flex items-start gap-3", !item.done && "text-muted-foreground")}
            key={`${item.unitTitle}-${item.text}`}
          >
            <LineMarker>
              <CanDoMark done={item.done} />
            </LineMarker>
            <span>
              {item.text}
              {!item.done && <span className="sr-only">{t(", not yet")}</span>}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
