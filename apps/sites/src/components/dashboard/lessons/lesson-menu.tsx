"use client";

import { dropLessonDraftAction, startLessonDraftAction } from "@/lib/dashboard/lesson-actions";
import { type EditedPageLesson } from "@zoonk/core/brands/lesson-drafts/get-lesson-draft";
import { LessonHistory } from "@zoonk/editor/lesson/lesson-history";
import { forgetKept } from "@zoonk/editor/page-lesson/use-saved-draft";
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
  QrCodeIcon,
  SquareArrowOutUpRightIcon,
  Trash2Icon,
} from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { ChangeMenu } from "../courses/change-menu";
import { useChangeActions } from "../dashboard-context";
import { useShowOnPage } from "../show-on-page";
import { useChangedLesson } from "./changed-lesson";
import { LanguageDrawer } from "./drafted/language-drawer";
import { toLessonPath } from "./lesson-path";
import { LessonLinkDrawer } from "./published-drawer";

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

    // The maker holds what was thrown away, and would save it again.
    if (course) {
      forgetKept(id);
      globalThis.location.reload();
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

/** What someone does with a lesson people can open. */
function OnPageItems({ onLink, path }: { onLink: () => void; path: string }) {
  const t = useExtracted();

  return (
    <>
      <DropdownMenuItem render={<a href={path} rel="noreferrer" target="_blank" />}>
        <SquareArrowOutUpRightIcon aria-hidden="true" />
        {t("See it on your page")}
      </DropdownMenuItem>
      <DropdownMenuItem aria-haspopup="dialog" onClick={onLink}>
        <QrCodeIcon aria-hidden="true" />
        {t({
          description: "Opens a lesson's link to copy and its QR code, to hand to people.",
          message: "Link and QR code",
        })}
      </DropdownMenuItem>
    </>
  );
}

function ShowItem({ isHidden, onPress }: { isHidden: boolean; onPress: () => void }) {
  const t = useExtracted();

  return (
    <DropdownMenuItem onClick={onPress}>
      {isHidden ? <EyeIcon aria-hidden="true" /> : <EyeOffIcon aria-hidden="true" />}
      {isHidden ? t("Show on your page") : t("Take it off your page")}
    </DropdownMenuItem>
  );
}

function DropItem({ isNew, onPress }: { isNew: boolean; onPress: () => void }) {
  const t = useExtracted();

  return (
    <DropdownMenuItem onClick={onPress}>
      <Trash2Icon aria-hidden="true" />
      {isNew ? t("Delete this draft") : t("Throw my changes away")}
    </DropdownMenuItem>
  );
}

/** What can be done with a whole lesson. */
export function LessonMenu({
  address,
  languages,
  lesson,
  placeId,
}: {
  /** Where the company's page is, such as `acme.zoonk.app`. */
  address: string;
  /** The page's other languages it isn't in yet. */
  languages: readonly string[];
  lesson: EditedPageLesson;
  placeId: string | null;
}) {
  const t = useExtracted();
  const router = useRouter();
  const actions = useChangeActions();
  const [showsHistory, setShowsHistory] = useState(false);
  const [showsLink, setShowsLink] = useState(false);
  /** As the menu had them: a press takes its language off, and one that failed is pressed again. */
  const [offered, setOffered] = useState<readonly string[] | null>(null);
  const { setShown } = useShowOnPage();
  const drop = useDropDraft(lesson);
  const { isChanged } = useChangedLesson();
  const { canEdit, course, draft, history } = lesson;
  const isEdited = lesson.isEdited || isChanged;
  const path = course && !course.isHidden ? toLessonPath(lesson) : null;

  return (
    <>
      <ChangeMenu label={t("Change “{title}”", { title: draft?.title ?? "" })}>
        {path && <OnPageItems onLink={() => setShowsLink(true)} path={path} />}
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
          <ShowItem
            isHidden={course.isHidden}
            onPress={() => setShown({ id: placeId, shown: course.isHidden })}
          />
        )}
        {(isEdited || !course) && <DropItem isNew={!course} onPress={() => void drop()} />}
      </ChangeMenu>
      {showsLink && path && (
        <LessonLinkDrawer address={address} onClose={() => setShowsLink(false)} path={path} />
      )}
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
