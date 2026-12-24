import { SchoolOnly } from "@/components/app/school-only";
import { LibraryChildSkeleton } from "@/components/library/page-skeleton";
import { readId } from "@/lib/read-query";
import { getGivePracticePath, getNewPlanPath } from "@/lib/school-paths";
import { getPlanForSkill } from "@zoonk/core/schools/teaching/plan-for-skill";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { redirect } from "@zoonk/learner-web/i18n/navigation";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/classes/[classId]/plan/skill">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Lesson plan") };
}

/** Goes to the class that teaches a skill, or to practice on it when nobody has written one. */
async function SkillPlan({ params, searchParams }: Props) {
  const [{ classId: asked }, query, locale] = await Promise.all([
    params,
    searchParams,
    getAppLocale(),
  ]);

  const classId = readId(asked) ?? notFound();
  const classSubjectId = readId(query.subject) ?? notFound();
  const skillId = readId(query.skill) ?? notFound();
  const personIds = typeof query.for === "string" ? query.for.split(",") : [];
  const plan = await getPlanForSkill({ classSubjectId, skillId });

  return redirect({
    href: plan?.isWritten
      ? getNewPlanPath({
          again: plan.wasTaught,
          gradeKey: plan.gradeKey,
          itemId: plan.itemId,
          subjectId: classSubjectId,
        })
      : getGivePracticePath({ classId, classSubjectId, personIds, skillId }),
    locale,
  });
}

export default async function SkillPlanPage(props: Props) {
  const t = await getExtracted();

  return (
    <Suspense
      fallback={
        <LibraryChildSkeleton
          back={{
            href: "/classes",
            label: t({
              description: "The groups of students a school teaches.",
              message: "Classes",
            }),
          }}
        />
      }
    >
      <SchoolOnly can={({ teaching }) => teaching === "change"} next="/classes">
        {() => <SkillPlan {...props} />}
      </SchoolOnly>
    </Suspense>
  );
}
