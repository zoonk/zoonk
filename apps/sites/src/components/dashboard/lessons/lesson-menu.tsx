"use client";

import { dropLessonDraftAction, startLessonDraftAction } from "@/lib/dashboard/lesson-actions";
import { type EditedPageLesson } from "@zoonk/core/brands/lesson-drafts/get-lesson-draft";
import { LessonHistory } from "@zoonk/editor/lesson/lesson-history";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { noteAppWrite } from "@zoonk/learner-web/lib/http/app-write-ledger";
import { Drawer, DrawerContent, DrawerPopup, DrawerTitle } from "@zoonk/ui/components/drawer";
import { DropdownMenuItem } from "@zoonk/ui/components/dropdown-menu";
import { showErrorToast, showSuccessToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import {
  EyeIcon,
  EyeOffIcon,
  HistoryIcon,
  LanguagesIcon,
  ListIcon,
  SquareArrowOutUpRightIcon,
  Trash2Icon,
} from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { ChangeMenu } from "../courses/change-menu";
import { useChangeActions } from "../dashboard-context";
import { useShowOnPage } from "../show-on-page";
import { LanguageDrawer } from "./drafted/language-drawer";

/** Throws the draft away, which one press brings back. */
function useDropDraft({ course, id }: EditedPageLesson) {
  const t = useExtracted();
  const router = useRouter();

  return async () => {
    const { data } = await safeAsync(() => noteAppWrite(dropLessonDraftAction(id)));

    if (data?.status !== "dropped") {
      showErrorToast(t("That didn’t work. Try again."));
      return;
    }

    if (course) {
      showSuccessToast(t("It says what’s on your page again"));
      router.refresh();
      return;
    }

    router.push("/dashboard/lessons");
    const { draft } = data;

    const undo = {
      label: t("Undo"),
      onClick: () => {
        void safeAsync(() => noteAppWrite(startLessonDraftAction({ draft, id }))).then(() =>
          router.push(`/dashboard/lessons/${id}`),
        );
      },
    };

    showSuccessToast(t("Draft deleted"), draft ? undo : undefined);
  };
}

/** What can be done with a whole lesson. */
export function LessonMenu({
  languages,
  lesson,
  placeId,
}: {
  /** The page's other languages it isn't in yet. */
  languages: readonly string[];
  lesson: EditedPageLesson;
  placeId: string | null;
}) {
  const t = useExtracted();
  const router = useRouter();
  const actions = useChangeActions();
  const [showsHistory, setShowsHistory] = useState(false);
  /** As the menu had them: a press takes its language off, and one that failed is pressed again. */
  const [offered, setOffered] = useState<readonly string[] | null>(null);
  const { setShown } = useShowOnPage();
  const drop = useDropDraft(lesson);
  const { canEdit, course, draft, history, isEdited, place } = lesson;

  return (
    <>
      <ChangeMenu label={t("Change “{title}”", { title: draft?.title ?? "" })}>
        {course && !course.isHidden && (
          <DropdownMenuItem
            render={
              <a
                href={`/lessons/${course.slug}${place > 1 ? `/${String(place)}` : ""}`}
                rel="noreferrer"
                target="_blank"
              />
            }
          >
            <SquareArrowOutUpRightIcon aria-hidden="true" />
            {t("See it on your page")}
          </DropdownMenuItem>
        )}
        {course?.isSeries && (
          <DropdownMenuItem onClick={() => router.push(`/dashboard/courses/${course.id}`)}>
            <ListIcon aria-hidden="true" />
            {t({
              description: "Opens the few lessons that go in order with this one.",
              message: "All of the series",
            })}
          </DropdownMenuItem>
        )}
        {languages.length > 0 && (
          <DropdownMenuItem aria-haspopup="dialog" onClick={() => setOffered(languages)}>
            <LanguagesIcon aria-hidden="true" />
            {t("Another language")}
          </DropdownMenuItem>
        )}
        {history.length > 0 && (
          <DropdownMenuItem aria-haspopup="dialog" onClick={() => setShowsHistory(true)}>
            <HistoryIcon aria-hidden="true" />
            {t("Past changes")}
          </DropdownMenuItem>
        )}
        {placeId && course && (
          <DropdownMenuItem onClick={() => setShown({ id: placeId, shown: course.isHidden })}>
            {course.isHidden ? <EyeIcon aria-hidden="true" /> : <EyeOffIcon aria-hidden="true" />}
            {course.isHidden ? t("Show on your page") : t("Take it off your page")}
          </DropdownMenuItem>
        )}
        {(isEdited || !course) && (
          <DropdownMenuItem onClick={() => void drop()}>
            <Trash2Icon aria-hidden="true" />
            {course ? t("Throw my changes away") : t("Delete this draft")}
          </DropdownMenuItem>
        )}
      </ChangeMenu>
      {offered && (
        <LanguageDrawer
          languages={offered}
          lessonId={lesson.id}
          onClose={() => {
            setOffered(null);
            router.refresh();
          }}
        />
      )}
      {showsHistory && (
        <Drawer onOpenChange={setShowsHistory} open>
          <DrawerPopup>
            <SheetHeader>
              <DrawerTitle>{t("Past changes")}</DrawerTitle>
            </SheetHeader>
            <DrawerContent className="pt-2 pb-6">
              <LessonHistory actions={actions} canUndo={canEdit} history={history} />
            </DrawerContent>
          </DrawerPopup>
        </Drawer>
      )}
    </>
  );
}
