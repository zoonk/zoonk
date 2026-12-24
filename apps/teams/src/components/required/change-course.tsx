"use client";

import { ConfirmDialog } from "@/components/confirm-dialog";
import { useChange } from "@/components/use-change";
import { changeLawCourseAction } from "@/lib/actions/required-actions";
import { getDraftPath } from "@/lib/training-paths";
import { LearnLink } from "@zoonk/learn/learn-link";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { Button, buttonVariants } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { useState } from "react";

/** Opens the course to edit it. While it's ours, it becomes the company's own first, which it's told before. */
export function ChangeCourse({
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
  const draft = getDraftPath({ company, trainingId });

  const label = t({
    description: "A button. Opens a course so the company can edit its lessons.",
    message: "Change it",
  });

  if (isOwnCourse) {
    return (
      <LearnLink
        className={buttonVariants({ edge: "end", size: "sm", variant: "ghost" })}
        href={draft}
      >
        {label}
      </LearnLink>
    );
  }

  return (
    <>
      <Button edge="end" onClick={() => setIsOpen(true)} size="sm" variant="ghost">
        {label}
      </Button>
      {isOpen && (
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
      )}
    </>
  );
}
