import { SchoolOnly } from "@/components/app/school-only";
import { SchoolRootPage } from "@/components/app/school-page";
import { ClassList, ClassListSkeleton } from "@/components/classes/class-list";
import { NoClasses } from "@/components/classes/no-classes";
import { toClassGroups } from "@/components/classes/to-class-groups";
import { canKeepClasses } from "@/lib/can-open";
import { getCurrentSchool } from "@/lib/current-school";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getClasses } from "@zoonk/core/schools/classes/get-classes";
import { LearnLink } from "@zoonk/learn/learn-link";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { buttonVariants } from "@zoonk/ui/components/button";
import { PlusIcon } from "lucide-react";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return {
    title: t({ description: "The groups of students a school teaches.", message: "Classes" }),
  };
}

async function Classes({ canAdd, schoolId }: { canAdd: boolean; schoolId: string }) {
  const [t, language, answer] = await Promise.all([
    getExtracted(),
    getAppLocale(),
    getClasses({ schoolId }),
  ]);

  const data = readyOrMissing(answer);

  if (data.classes.length === 0) {
    return <NoClasses canAdd={canAdd} />;
  }

  return (
    <ClassList
      groups={toClassGroups({
        data,
        language,
        nameTime: (values) =>
          t({
            description:
              "[date-and-time] A day and the time a class starts, such as Thursday at 9:00.",
            message: "{day} at {time}",
            values,
          }),
        nobody: t({ description: "A subject that has no teacher.", message: "Nobody yet" }),
        yours: t({
          description:
            "Over the classes someone teaches, when they also see their school's others.",
          message: "Your classes",
        }),
      })}
    />
  );
}

/** There from the first class on. Before it, the page's own button makes one. */
async function NewClassLink() {
  const [t, current] = await Promise.all([getExtracted(), getCurrentSchool()]);

  if (!current || !canKeepClasses(current.areas)) {
    return null;
  }

  const answer = await getClasses({ schoolId: current.school.id });

  return (
    answer.status === "ready" &&
    answer.data.classes.length > 0 && (
      <LearnLink className={buttonVariants({ size: "sm", variant: "outline" })} href="/classes/new">
        <PlusIcon aria-hidden="true" />
        {t("New class")}
      </LearnLink>
    )
  );
}

export default async function ClassesPage() {
  const t = await getExtracted();

  return (
    <SchoolRootPage
      action={
        <Suspense fallback={null}>
          <NewClassLink />
        </Suspense>
      }
      title={t({ description: "The groups of students a school teaches.", message: "Classes" })}
    >
      <Suspense fallback={<ClassListSkeleton />}>
        <SchoolOnly
          can={({ classes }, { kind }) => classes !== undefined && kind !== "network"}
          next="/classes"
        >
          {({ areas, school }) => <Classes canAdd={canKeepClasses(areas)} schoolId={school.id} />}
        </SchoolOnly>
      </Suspense>
    </SchoolRootPage>
  );
}
