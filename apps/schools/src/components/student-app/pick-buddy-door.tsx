"use client";

import { BUDDY_KINDS } from "@zoonk/learn/buddies/buddy-labels";
import { Buddy } from "@zoonk/ui/components/buddy";
import { useExtracted } from "next-intl";
import { useRef, useState } from "react";
import { LazyBuddyDialog } from "../buddy/lazy-buddy-dialog";
import { SCHOOL_LOOK } from "../buddy/school-buddy";
import { Door } from "../look/doors";

const MOST_SHOWN = 3;

/** On a student's Today until they pick one, and never again. */
export function PickBuddyDoor({ personId }: { personId: string }) {
  const t = useExtracted();
  const opener = useRef<Element | null>(null);
  const [isPicking, setIsPicking] = useState(false);

  return (
    <>
      <Door
        art={
          <span className="flex items-end justify-center">
            {BUDDY_KINDS.slice(0, MOST_SHOWN).map((kind) => (
              <Buddy
                {...SCHOOL_LOOK}
                className="[--buddy-height:2.25rem]"
                fit="ink"
                key={kind}
                kind={kind}
              />
            ))}
          </span>
        }
        open={{
          onClick: () => {
            opener.current = document.activeElement;
            setIsPicking(true);
          },
        }}
        title={t("Choose your buddy")}
      />
      {isPicking && (
        <LazyBuddyDialog
          buddy={null}
          onClose={() => {
            setIsPicking(false);

            if (opener.current instanceof HTMLElement) {
              opener.current.focus();
            }
          }}
          personId={personId}
        />
      )}
    </>
  );
}
