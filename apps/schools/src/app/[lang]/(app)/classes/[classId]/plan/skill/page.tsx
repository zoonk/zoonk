import { SchoolOnly } from "@/components/app/school-only";
import { ReadPage } from "@/components/library/page-skeleton";
import { getPathsPath } from "@/lib/learning-paths";
import { getAnotherTopicPath } from "@/lib/library-paths";
import { readId } from "@/lib/read-query";
import { getNewPlanPath } from "@/lib/school-paths";
import { getClassLearning } from "@zoonk/core/schools/day/get-class-learning";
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

/**
 * Goes to the lesson that teaches a skill, to a path to it when nobody has written one, or to write it. With neither,
 * the skill is looked up among the class's topics.
 */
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

  const [plan, [practice], learning] = await Promise.all([
    getPlanForSkill({ classSubjectId, skillId }),
    listSkillsToGive({ classSubjectId, personIds, skillIds: [skillId] }),
    getClassLearning({ classSubjectId }),
  ]);

  if (plan && (plan.isWritten || !practice)) {
    const { gradeKey, itemId } = plan;

    return redirect({
      href: getNewPlanPath({ gradeKey, itemId, subjectId: classSubjectId }),
      locale,
    });
  }

  const find = learning?.skills.find(({ id }) => id === skillId)?.name;

  return redirect({
    href: practice
      ? getPathsPath({ classId, classSubjectId, personIds, skillId })
      : getAnotherTopicPath({ classId, find, subjectId: classSubjectId }),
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
