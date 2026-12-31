import { getClassPlanPath } from "@/lib/library-paths";
import {
  getAskPath,
  getClassPath,
  getClassWorkPath,
  getGivePath,
  getGradesPath,
} from "@/lib/school-paths";
import { type SeenClass } from "@zoonk/core/schools/day/see-class";
import { readName } from "@zoonk/core/schools/places/read-name";
import { getSchoolWords } from "@zoonk/core/schools/schools/get-school-words";
import { PageTab, PageTabs } from "@zoonk/learn/_components/page-tabs";
import { LearnLink } from "@zoonk/learn/learn-link";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { buttonVariants } from "@zoonk/ui/components/button";
import { HandIcon, PlusIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";
import { nameTaught } from "../classes/to-class-groups";
import { ClassMenu } from "./class-menu";

/** What a teacher does with the class most. An empty one has nobody to give anything to. */
async function ClassActions({
  className,
  seen: { hasLessons, id, may, students },
}: {
  className: string;
  seen: Pick<SeenClass, "hasLessons" | "id" | "may" | "students">;
}) {
  const t = await getExtracted();

  return (
    <div className={className}>
      {may.askRoom && (
        <LearnLink
          className={buttonVariants({ size: "lg", variant: "outline" })}
          href={getAskPath({ classId: id })}
        >
          <HandIcon aria-hidden="true" data-icon="inline-start" />
          {t({ description: "A teacher asks the whole class at once.", message: "Ask everyone" })}
        </LearnLink>
      )}
      {may.giveWork && students.length > 0 && (
        <LearnLink
          className={buttonVariants({ size: "lg", variant: "outline" })}
          href={getGivePath({ classId: id })}
        >
          <PlusIcon aria-hidden="true" data-icon="inline-start" />
          {hasLessons
            ? t({
                description: "[button] A teacher gives a class something to do.",
                message: "Give work",
              })
            : t("New test")}
        </LearnLink>
      )}
    </div>
  );
}

/** The top of every page about one class. */
export async function ClassPage({
  action,
  bar,
  children,
  seen,
  tab,
}: {
  /** What ends the title's row, in place of attendance and giving work. */
  action?: React.ReactNode;
  /** The page's main action, in a `BottomBar`. */
  bar?: React.ReactNode;
  children: React.ReactNode;
  tab: "grades" | "plan" | "students" | "work";
  seen: Pick<
    SeenClass,
    | "hasLessons"
    | "id"
    | "languages"
    | "may"
    | "name"
    | "schoolId"
    | "students"
    | "subjects"
    | "taught"
  >;
}) {
  const { hasLessons, id, languages, may, name, schoolId, students, subjects, taught } = seen;
  const [t, language] = await Promise.all([getExtracted(), getAppLocale()]);
  const words = await getSchoolWords({ language, schoolId });

  const subtitle = [
    nameTaught(
      taught
        .filter(({ isMine }) => isMine)
        .map((subject) => readName({ language, languages, name: subject.name })),
    ),
    students.length > 0 &&
      t("{count, plural, =0 {# students} one {# student} other {# students}}", {
        count: students.length,
      }),
  ];

  const hasActions = !action && (may.askRoom || (may.giveWork && students.length > 0));

  return (
    <PlaceChildPage
      actions={<ClassMenu id={id} may={may} />}
      back={{
        href: "/classes",
        label: t({ description: "The groups of students a school teaches.", message: "Classes" }),
      }}
      bar={bar}
      action={
        action ??
        (hasActions && <ClassActions className="flex shrink-0 gap-2 max-sm:hidden" seen={seen} />)
      }
      subtitle={subtitle.filter(Boolean).join(" · ")}
      title={name}
    >
      {hasActions && <ClassActions className="flex gap-2 *:flex-1 sm:hidden" seen={seen} />}
      {(may.plan || may.seeWork || may.seeMarks) && (
        <PageTabs label={t({ description: "A page about one class.", message: "Class" })}>
          <PageTab current={tab === "students"} href={getClassPath(id)}>
            {t("Students")}
          </PageTab>
          {may.plan && (
            <PageTab current={tab === "plan"} href={getClassPlanPath(id)}>
              {t({ description: "What a class is going to be taught.", message: "Planning" })}
            </PageTab>
          )}
          {may.seeWork && (
            <PageTab current={tab === "work"} href={getClassWorkPath(id)}>
              {hasLessons
                ? t({
                    description: "[class-work] What a class was given to do.",
                    id: "classWork",
                    message: "Work",
                  })
                : t("Tests")}
            </PageTab>
          )}
          {may.seeMarks && words && (
            <PageTab
              current={tab === "grades"}
              href={getGradesPath({
                classId: id,
                subjectId: subjects.find(({ maySeeMarks }) => maySeeMarks)?.id,
              })}
            >
              {words.marks}
            </PageTab>
          )}
        </PageTabs>
      )}
      {children}
    </PlaceChildPage>
  );
}
