import {
  getAskPath,
  getAttendancePath,
  getClassKeysPath,
  getClassPath,
  getClassWorkPath,
  getGivePath,
} from "@/lib/school-paths";
import { type SeenClass } from "@zoonk/core/schools/day/see-class";
import { PageTab, PageTabs } from "@zoonk/learn/_components/page-tabs";
import { LearnLink } from "@zoonk/learn/learn-link";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { buttonVariants } from "@zoonk/ui/components/button";
import { ClipboardCheckIcon, HandIcon, KeyRoundIcon, PlusIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";

/** The top of every page about one class. */
export async function ClassPage({
  askedSubjectId,
  children,
  seen: { id, may, name },
  subjectId,
  tab,
}: {
  /** The subject this person picked themselves, when they did. */
  askedSubjectId?: string;
  children: React.ReactNode;
  /** The subject on screen, which giving work starts from. */
  subjectId?: string;
  tab: "students" | "work";
  seen: Pick<SeenClass, "id" | "may" | "name">;
}) {
  const t = await getExtracted();

  return (
    <PlaceChildPage
      actions={
        <>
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
      readout={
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
      }
      title={name}
    >
      {may.seeWork && (
        <PageTabs label={t({ description: "A page about one class.", message: "Class" })}>
          <PageTab current={tab === "students"} href={getClassPath(id)}>
            {t("Students")}
          </PageTab>
          <PageTab current={tab === "work"} href={getClassWorkPath(id)}>
            {t({ description: "[noun] What a class was given to do.", message: "Work" })}
          </PageTab>
        </PageTabs>
      )}
      {children}
    </PlaceChildPage>
  );
}
