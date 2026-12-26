"use client";

import { SURFACE_CLASS } from "@zoonk/learn/_components/surface";
import { BUDDY_KINDS } from "@zoonk/learn/buddies/buddy-labels";
import { Buddy } from "@zoonk/ui/components/buddy";
import { Button } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { useRef, useState } from "react";
import { LazyBuddyDialog } from "./lazy-buddy-dialog";
import { SCHOOL_LOOK } from "./school-buddy";

/** On a student's Today until they pick one, and never again. */
export function PickBuddyCard({ personId }: { personId: string }) {
  const t = useExtracted();
  const trigger = useRef<HTMLButtonElement>(null);
  const [isPicking, setIsPicking] = useState(false);

  const close = () => {
    setIsPicking(false);
    trigger.current?.focus();
  };

  return (
    <div
      className={cn(
        SURFACE_CLASS,
        "flex flex-wrap items-center justify-between gap-x-6 gap-y-4 px-5 py-4 sm:px-7",
      )}
    >
      <span aria-hidden="true" className="flex items-end gap-2">
        {BUDDY_KINDS.map((kind) => (
          <Buddy
            {...SCHOOL_LOOK}
            className="[--buddy-height:3.75rem]"
            fit="ink"
            key={kind}
            kind={kind}
          />
        ))}
      </span>
      <Button
        aria-haspopup="dialog"
        className="max-sm:w-full"
        onClick={() => setIsPicking(true)}
        ref={trigger}
        size="lg"
        variant="outline"
      >
        {t("Choose your buddy")}
      </Button>
      {isPicking && <LazyBuddyDialog buddy={null} onClose={close} personId={personId} />}
    </div>
  );
}
