"use client";

import { CheckIcon, ChevronRightIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { MonthStop } from "./month-road";

/** What's behind somebody on a `MonthRoad`, as one stop, so the road starts where they are. A press shows each. */
export function DoneStops({ children, count }: { children: React.ReactNode; count: number }) {
  const t = useExtracted();
  const [isOpen, setIsOpen] = useState(false);

  // One fold for one stop would only hide its name.
  if (count < 2) {
    return children;
  }

  return (
    <>
      <MonthStop
        art={<CheckIcon aria-hidden="true" className="size-1/2" strokeWidth={3} />}
        open={{ isExpanded: isOpen, onClick: () => setIsOpen(!isOpen) }}
        state="folded"
        title={
          <>
            {t({
              description:
                "Under what a company still has to do for a training: opens the things that are done.",
              message: "{count, number} done",
              values: { count },
            })}
            <ChevronRightIcon
              aria-hidden="true"
              className={
                isOpen
                  ? "text-muted-foreground ms-1 inline size-3.5 rotate-90"
                  : "text-muted-foreground ms-1 inline size-3.5"
              }
            />
          </>
        }
      />
      {isOpen && children}
    </>
  );
}
