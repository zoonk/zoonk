"use client";

import { type BrandLessonDetail } from "@zoonk/core/brands/courses/get-brand-lesson";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { LearnLink } from "@zoonk/learn/learn-link";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@zoonk/ui/components/alert-dialog";
import { buttonVariants } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { isChanged } from "../lesson/draft-checks";
import { readKeptDraft } from "../lesson/use-lesson-draft";

/**
 * Opens the lesson as learners play it, at the app's own page for `LessonPreview`. Only what's live
 * plays there, so someone with edits that aren't is told before they go looking for them.
 */
export function TryLesson({
  canEdit,
  href,
  lesson,
}: {
  canEdit: boolean;
  href: string;
  lesson: BrandLessonDetail;
}) {
  const t = useExtracted();
  const [asking, setAsking] = useState(false);

  function holdsEdits(): boolean {
    const draft = canEdit ? readKeptDraft(lesson.id) : null;
    return draft !== null && isChanged(draft, lesson);
  }

  return (
    <>
      <LearnLink
        className={buttonVariants({ size: "bar", variant: "outline" })}
        href={href}
        onNavigate={(event) => {
          if (holdsEdits()) {
            event.preventDefault();
            setAsking(true);
          }
        }}
      >
        {t({
          description: "Opens a lesson its writer is editing, to take it as a learner does.",
          message: "Try it",
        })}
      </LearnLink>

      <AlertDialog onOpenChange={setAsking} open={asking}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("Your edits aren’t live yet")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("You’ll try the lesson without them. Publish first to try them too.")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("Keep editing")}</AlertDialogCancel>
            <EnterLink href={href} link={LearnLink} onClick={() => setAsking(false)} size="lg">
              {t("Try it anyway")}
            </EnterLink>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
