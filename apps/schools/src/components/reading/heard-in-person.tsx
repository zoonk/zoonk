"use client";

import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { TitledSheet } from "@zoonk/learn/_components/titled-sheet";
import { DrawerFooter } from "@zoonk/ui/components/drawer";
import { useExtracted } from "next-intl";
import { useRef } from "react";
import { type ForStudent, useSaveForStudent } from "../work/use-save-for-student";
import { heardInPersonAction } from "../work/work-actions";

/** For a student who read to their teacher and not to a device. */
export function HeardInPerson({ assignmentId, enrollmentId, name, onClose }: ForStudent) {
  const t = useExtracted();
  const key = useRef<string | null>(null);
  const { isSaving, save } = useSaveForStudent({ onClose });

  /** One for all the tries of a press, so one whose answer got lost isn't a second reading. */
  const getKey = () => {
    key.current ??= crypto.randomUUID();
    return key.current;
  };

  return (
    <TitledSheet onClose={onClose} title={name}>
      <DrawerFooter>
        <EnterButton
          busy={isSaving}
          className="w-full"
          onClick={() => save(() => heardInPersonAction(getKey(), { assignmentId, enrollmentId }))}
          size="lg"
        >
          {t({
            description: "[button] A student read a text to their teacher, not to a device.",
            message: "They read it to me",
          })}
        </EnterButton>
      </DrawerFooter>
    </TitledSheet>
  );
}
