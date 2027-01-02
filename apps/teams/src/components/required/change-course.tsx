"use client";

import { ConfirmDialog } from "@/components/confirm-dialog";
import { useChange } from "@/components/use-change";
import { changeLawCourseAction } from "@/lib/actions/required-actions";
import { getCoursePath } from "@/lib/training-paths";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { useExtracted } from "next-intl";
import { useState } from "react";

/** While it's ours, it becomes the company's own first, which they're told before. */
export function useChangeCourse({
  company,
  isOwnCourse,
  trainingId,
}: {
  company: string;
  isOwnCourse: boolean;
  trainingId: string;
}) {
  const t = useExtracted();
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const { change, pending } = useChange();
  const draft = getCoursePath({ company, trainingId });

  const label = t({
    description: "A menu item. Opens a course so the company can edit its lessons.",
    message: "Change the lessons",
  });

  return {
    label,
    press: () => (isOwnCourse ? router.push(draft) : setIsOpen(true)),
    sheet: isOpen && (
      <ConfirmDialog
        action={label}
        busy={pending}
        description={t({
          description: "What happens when a company starts to edit a course Zoonk wrote.",
          message: "You get your own copy to edit. When we update ours, yours stays the same.",
        })}
        onClose={() => setIsOpen(false)}
        onConfirm={() =>
          change(() => changeLawCourseAction({ company, input: { trainingId } }), {
            onReady: () => router.push(draft),
          })
        }
        title={t({
          description: "Asks before a course Zoonk wrote becomes a company's own copy.",
          message: "Make this course yours?",
        })}
        variant="default"
      />
    ),
  };
}
