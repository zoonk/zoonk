"use client";

import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { DrawerFooter } from "@zoonk/ui/components/drawer";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useRef, useTransition } from "react";
import { StudentSheet } from "../work/student-sheet";
import { heardInPersonAction } from "../work/work-actions";

/** For a student who read to their teacher and not to a device. */
export function HeardInPerson({
  assignmentId,
  enrollmentId,
  name,
  onClose,
}: {
  assignmentId: string;
  enrollmentId: string;
  name: string;
  onClose: () => void;
}) {
  const t = useExtracted();
  const router = useRouter();
  const failed = useChangeSaveFailed();
  const key = useRef<string | null>(null);
  const [isSaving, startSaving] = useTransition();

  /** One for all the tries of a press, so one whose answer got lost isn't a second reading. */
  const getKey = () => {
    key.current ??= crypto.randomUUID();
    return key.current;
  };

  const save = () =>
    startSaving(async () => {
      const { data: isSaved } = await safeAsync(() =>
        heardInPersonAction(getKey(), { assignmentId, enrollmentId }),
      );

      if (isSaved) {
        onClose();
        router.refresh();
      } else {
        failed();
      }
    });

  return (
    <StudentSheet onClose={onClose} title={name}>
      <DrawerFooter>
        <EnterButton busy={isSaving} className="w-full" onClick={save} size="lg">
          {t({
            description: "[button] A student read a text to their teacher, not to a device.",
            message: "They read it to me",
          })}
        </EnterButton>
      </DrawerFooter>
    </StudentSheet>
  );
}
