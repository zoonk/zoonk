"use client";

import { translateCourseAction } from "@/lib/dashboard/course-actions";
import { type PublishAnswer } from "@zoonk/core/brands/changes/publish-answer";
import { type BrandCourseDetail } from "@zoonk/core/brands/courses/get-brand-course";
import {
  ListGroup,
  ListRowButton,
  ListRowContent,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { Drawer, DrawerContent, DrawerPopup, DrawerTitle } from "@zoonk/ui/components/drawer";
import { DropdownMenuItem } from "@zoonk/ui/components/dropdown-menu";
import { getLanguageName } from "@zoonk/utils/languages";
import {
  ArrowDownUpIcon,
  DownloadIcon,
  EyeIcon,
  EyeOffIcon,
  LanguagesIcon,
  QrCodeIcon,
  SquareArrowOutUpRightIcon,
  Trash2Icon,
} from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { LessonLinkDrawer } from "../lessons/published-drawer";
import { useShowOnPage } from "../show-on-page";
import { usePublish } from "../use-publish";
import { ChangeMenu } from "./change-menu";
import { type CourseEdits } from "./use-course-edits";

type OnPage = NonNullable<BrandCourseDetail["onPage"]>;

function LanguageRow({
  language,
  ...press
}: Pick<React.ComponentProps<typeof ListRowButton>, "disabled" | "onClick"> & {
  language: string;
}) {
  const locale = useAppLocale();

  return (
    <ListRowButton {...press}>
      <ListRowContent>
        <ListRowTitle>
          {getLanguageName({ targetLanguage: language, userLanguage: locale })}
        </ListRowTitle>
      </ListRowContent>
    </ListRowButton>
  );
}

/** Picking one starts the course in it, with every lesson to write there. */
function CourseLanguages({
  courseId,
  languages,
  onClose,
}: {
  courseId: string;
  languages: readonly string[];
  onClose: () => void;
}) {
  const t = useExtracted();
  const router = useRouter();
  const { publish, publishing } = usePublish();

  function start(language: string) {
    const added: { courseId?: string } = {};

    publish({
      onPublished: () => {
        onClose();

        if (added.courseId) {
          router.push(`/dashboard/courses/${added.courseId}`);
        }
      },
      save: async (keyOf): Promise<PublishAnswer> => {
        const sends = { courseId, language };
        const answer = await translateCourseAction({ ...sends, requestKey: keyOf(sends) });
        added.courseId = "courseId" in answer ? answer.courseId : undefined;
        return answer;
      },
    });
  }

  return (
    <Drawer onOpenChange={(open) => !open && !publishing && onClose()} open>
      <DrawerPopup>
        <SheetHeader>
          <DrawerTitle>{t("Another language")}</DrawerTitle>
        </SheetHeader>
        <DrawerContent className="pt-2 pb-6">
          <ListGroup>
            {languages.map((language) => (
              <LanguageRow
                disabled={publishing}
                key={language}
                language={language}
                onClick={() => start(language)}
              />
            ))}
          </ListGroup>
        </DrawerContent>
      </DrawerPopup>
    </Drawer>
  );
}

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

/** Everything about a course of the page that isn't its words or its lessons. */
export function PageCourseMenu({
  address,
  canEdit,
  course,
  edits: { remove, toStaying },
  onOrder,
  onPage,
}: {
  address: string;
  canEdit: boolean;
  course: BrandCourseDetail;
  edits: CourseEdits;
  /** Left out for a course with one chapter. */
  onOrder?: () => void;
  onPage: OnPage;
}) {
  const t = useExtracted();
  const { setShown } = useShowOnPage();
  const [opened, setOpened] = useState<"languages" | "link" | null>(null);
  const { chapters, id, title } = course;
  const { isHidden, isLive, isTranslation, openLanguages, placeId } = onPage;
  const isFound = isLive && !isHidden;
  const canTranslate = canEdit && isLive && !isTranslation && openLanguages.length > 0;

  const hasWritten = chapters.some(({ lessons }) =>
    lessons.some(({ state }) => state.status === "live"),
  );

  return (
    <>
      <ChangeMenu label={t("Change “{title}”", { title })}>
        {isFound && <OnPageItems onLink={() => setOpened("link")} path={onPage.address} />}
        {canTranslate && (
          <DropdownMenuItem aria-haspopup="dialog" onClick={() => setOpened("languages")}>
            <LanguagesIcon aria-hidden="true" />
            {t("Another language")}
          </DropdownMenuItem>
        )}
        {canEdit && onOrder && (
          <DropdownMenuItem aria-haspopup="dialog" onClick={onOrder}>
            <ArrowDownUpIcon aria-hidden="true" />
            {t("Order of the chapters")}
          </DropdownMenuItem>
        )}
        {hasWritten && (
          <DropdownMenuItem render={<a download href={`/api/dashboard/courses/${id}`} />}>
            <DownloadIcon aria-hidden="true" />
            {t({ description: "Downloads a course's lessons as a file.", message: "Export" })}
          </DropdownMenuItem>
        )}
        {canEdit && isLive && !isTranslation && (
          <DropdownMenuItem
            onClick={() =>
              setShown({
                id: placeId,
                message: isHidden ? undefined : toStaying(t("It’s off your page")),
                shown: isHidden,
              })
            }
          >
            {isHidden ? <EyeIcon aria-hidden="true" /> : <EyeOffIcon aria-hidden="true" />}
            {isHidden ? t("Show on your page") : t("Take it off your page")}
          </DropdownMenuItem>
        )}
        {canEdit && (
          <DropdownMenuItem onClick={() => remove({ id, model: "Course" })}>
            <Trash2Icon aria-hidden="true" />
            {t("Delete")}
          </DropdownMenuItem>
        )}
      </ChangeMenu>
      {opened === "link" && (
        <LessonLinkDrawer
          address={address}
          embed={null}
          onClose={() => setOpened(null)}
          path={onPage.address}
        />
      )}
      {opened === "languages" && (
        <CourseLanguages courseId={id} languages={openLanguages} onClose={() => setOpened(null)} />
      )}
    </>
  );
}
