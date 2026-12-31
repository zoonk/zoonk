import { SchoolOnly } from "@/components/app/school-only";
import { ReadPage } from "@/components/library/page-skeleton";
import { getNewPlanPath } from "@/lib/library-paths";
import { readId } from "@/lib/read-query";
import { getGivePracticePath } from "@/lib/school-paths";
import { getPlanForSkill } from "@zoonk/core/schools/teaching/plan-for-skill";
import { listSkillsToGive } from "@zoonk/core/schools/work/get-to-give";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { redirect } from "@zoonk/learner-web/i18n/navigation";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";

type Props = PageProps<"/[lang]/classes/[classId]/plan/skill">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Lesson plan") };
}

/** Goes to the lesson that teaches a skill, to practice on it when nobody has written one, or to write it. */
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

  const [plan, [practice]] = await Promise.all([
    getPlanForSkill({ classSubjectId, skillId }),
    listSkillsToGive({ classSubjectId, personIds, skillIds: [skillId] }),
  ]);

  return redirect({
    href:
      plan && (plan.isWritten || !practice)
        ? getNewPlanPath({
            gradeKey: plan.gradeKey,
            itemId: plan.itemId,
            subjectId: classSubjectId,
          })
        : getGivePracticePath({ classId, classSubjectId, personIds, skillId }),
    locale,
  });
}

export default function SkillPlanPage(props: Props) {
  return (
    <ReadPage from="classes">
      <SchoolOnly can={({ teaching }) => teaching === "change"} next="/classes">
        {() => <SkillPlan {...props} />}
      </SchoolOnly>
    </ReadPage>
  );
}
