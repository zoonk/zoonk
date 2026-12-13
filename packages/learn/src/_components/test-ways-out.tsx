"use client";

import { Button } from "@zoonk/ui/components/button";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerPopup,
  DrawerTitle,
} from "@zoonk/ui/components/drawer";
import { useExtracted } from "next-intl";
import { useTaskExitAsk } from "./task-close";

/** The set's button height for the pointer in use, growing only when a long label wraps. */
const WAY_OUT_CLASS =
  "h-auto min-h-control max-w-full py-1.5 text-center text-balance whitespace-normal";

/**
 * A test's two ways out, behind its ✕: leave and come back to it, or end it with the answers
 * given. Offered only while stopping gives a result; before that the ✕ just leaves. `hint` takes
 * the place of the line on what stopping does.
 */
export function TestWaysOut({
  hint,
  onStop,
  waits = false,
}: {
  hint?: string;
  onStop: () => void;
  waits?: boolean;
}) {
  const t = useExtracted();
  const { onLeave, onOpenChange, open } = useTaskExitAsk();

  return (
    <Drawer onOpenChange={onOpenChange} open={open}>
      <DrawerPopup>
        <DrawerHeader closeLabel={t("Close")}>
          <DrawerTitle>{t("Leave the test?")}</DrawerTitle>
          <DrawerDescription>
            {hint ?? t("If you stop now, questions you haven't answered won't count.")}
          </DrawerDescription>
        </DrawerHeader>

        <DrawerContent
          className="flex flex-col gap-2 pt-2 pb-[max(1.5rem,env(safe-area-inset-bottom))]"
          data-slot="test-ways-out"
        >
          <Button className={WAY_OUT_CLASS} onClick={onLeave} size="lg">
            {t("Finish later")}
          </Button>

          <Button
            className={WAY_OUT_CLASS}
            disabled={waits}
            focusableWhenDisabled
            onClick={() => {
              onOpenChange(false);
              onStop();
            }}
            size="lg"
            variant="outline"
          >
            {t("Stop and use my answers")}
          </Button>
        </DrawerContent>
      </DrawerPopup>
    </Drawer>
  );
}
