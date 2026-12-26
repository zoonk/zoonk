"use client";

import { ConfirmDialog } from "@/components/confirm-dialog";
import { useChange } from "@/components/use-change";
import { retireTrainingAction } from "@/lib/actions/training-actions";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { useTakenOffWords } from "./taken-off-words";

type Course = { id: string; title: string };

/** `back` is where it was listed. */
export function useTakeOff({
  back,
  company,
  course: { id: trainingId, title },
}: {
  back: string;
  company: string;
  course: Course;
}) {
  const t = useExtracted();
  const router = useRouter();
  const words = useTakenOffWords();
  const { change, pending } = useChange();
  const [isOpen, setIsOpen] = useState(false);
  const close = () => setIsOpen(false);

  const label = t("Take it off the list");

  return {
    label,
    press: () => setIsOpen(true),
    sheet: isOpen && (
      <ConfirmDialog
        action={label}
        busy={pending}
        description={words}
        onClose={close}
        onConfirm={() =>
          change(() => retireTrainingAction(company, { trainingId }), {
            onReady: () => router.push(back),
          })
        }
        title={t({
          description: "Asks before a course leaves a company's list. {title} is the course.",
          message: "Take {title} off the list?",
          values: { title },
        })}
      />
    ),
  };
}
