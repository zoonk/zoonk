"use client";

import { AdminConfirmDialog } from "@/components/admin-confirm-dialog";
import { Button } from "@zoonk/ui/components/button";
import { showSuccessToast } from "@zoonk/ui/components/toast";
import { redraftLessonAction } from "./_actions/redraft-lesson";

/** For a shared lesson whose drafts were set aside, once a fix for what held them back shipped. */
export function RedraftLessonDialog({ lessonId, title }: { lessonId: string; title: string }) {
  return (
    <AdminConfirmDialog
      action={redraftLessonAction}
      confirmLabel="Write it again"
      description="Its held-back drafts are cleared and a new draft is written and reviewed. Plans that skipped it can plan it again once it passes."
      onConfirmed={() => showSuccessToast("Started writing the lesson again.")}
      title={`Write “${title}” again?`}
      trigger={
        <Button className="self-start" size="bar" variant="outline">
          Write again
        </Button>
      }
    >
      <input name="lessonId" type="hidden" value={lessonId} />
    </AdminConfirmDialog>
  );
}
