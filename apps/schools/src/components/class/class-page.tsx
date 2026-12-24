import {
  getAskPath,
  getAttendancePath,
  getClassKeysPath,
  getClassPath,
  getClassWorkPath,
  getGivePath,
  getGradesPath,
  getNewMessagePath,
} from "@/lib/school-paths";
import { type SeenClass } from "@zoonk/core/schools/day/see-class";
import { getSchoolWords } from "@zoonk/core/schools/schools/get-school-words";
import { PageTab, PageTabs } from "@zoonk/learn/_components/page-tabs";
import { LearnLink } from "@zoonk/learn/learn-link";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { buttonVariants } from "@zoonk/ui/components/button";
import {
  ClipboardCheckIcon,
  HandIcon,
  KeyRoundIcon,
  MessageCircleIcon,
  PlusIcon,
} from "lucide-react";
import { getExtracted } from "next-intl/server";

/** The top of every page about one class. */
export async function ClassPage({
  askedSubjectId,
  bar,
  children,
  readout,
  seen: { id, may, name, schoolId },
  subjectId,
  tab,
}: {
  /** The subject this person picked themselves, when they did. */
  askedSubjectId?: string;
  /** The page's main action, in a `BottomBar`. */
  bar?: React.ReactNode;
  children: React.ReactNode;
  /** What ends the title's row, in place of attendance and giving work. */
  readout?: React.ReactNode;
  /** The subject on screen, which giving work starts from. */
  subjectId?: string;
  tab: "grades" | "students" | "work";
  seen: Pick<SeenClass, "id" | "may" | "name" | "schoolId">;
}) {
  const [t, language] = await Promise.all([getExtracted(), getAppLocale()]);
  const words = await getSchoolWords({ language, schoolId });

  return (
    <PlaceChildPage
      actions={
        <>
          {may.writeFamilies && (
            <LearnLink
              aria-label={t("Write to the families")}
              className={buttonVariants({ size: "icon-bar", variant: "outline" })}
              href={getNewMessagePath({ classId: id })}
            >
              <MessageCircleIcon aria-hidden="true" />
            </LearnLink>
          )}
          {may.seeKeys && (
            <LearnLink
              aria-label={t("How students sign in")}
              className={buttonVariants({ size: "icon-bar", variant: "outline" })}
              href={getClassKeysPath(id)}
            >
              <KeyRoundIcon aria-hidden="true" />
            </LearnLink>
          )}
          {may.askRoom && (
            <LearnLink
              className={buttonVariants({ size: "bar", variant: "outline" })}
              href={getAskPath({ classId: id, subjectId: askedSubjectId })}
            >
              <HandIcon aria-hidden="true" data-icon="inline-start" />
              {t({
                description: "A teacher asks the whole class at once.",
                message: "Ask everyone",
              })}
            </LearnLink>
          )}
        </>
      }
      back={{
        href: "/classes",
        label: t({ description: "The groups of students a school teaches.", message: "Classes" }),
      }}
      bar={bar}
      readout={
        readout ?? (
          <div className="flex shrink-0 gap-2">
            {may.seeAttendance && (
              <LearnLink
                className={buttonVariants({ size: "lg", variant: "outline" })}
                href={getAttendancePath(id)}
              >
                <ClipboardCheckIcon aria-hidden="true" />
                <span className="max-sm:sr-only">{t("Attendance")}</span>
              </LearnLink>
            )}
            {may.giveWork && (
              <LearnLink
                className={buttonVariants({ size: "lg", variant: "outline" })}
                href={getGivePath({ classId: id, subjectId })}
              >
                <PlusIcon aria-hidden="true" data-icon="inline-start" />
                {t({
                  description: "[button] A teacher gives a class something to do.",
                  message: "Give work",
                })}
              </LearnLink>
            )}
          </div>
        )
      }
      title={name}
    >
      {(may.seeWork || may.seeMarks) && (
        <PageTabs label={t({ description: "A page about one class.", message: "Class" })}>
          <PageTab current={tab === "students"} href={getClassPath(id)}>
            {t("Students")}
          </PageTab>
          {may.seeWork && (
            <PageTab current={tab === "work"} href={getClassWorkPath(id)}>
              {t({ description: "[noun] What a class was given to do.", message: "Work" })}
            </PageTab>
          )}
          {may.seeMarks && words && (
            <PageTab current={tab === "grades"} href={getGradesPath({ classId: id })}>
              {words.marks}
            </PageTab>
          )}
        </PageTabs>
      )}
      {children}
    </PlaceChildPage>
  );
}
