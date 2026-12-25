import { FreshVisit } from "@/components/app/fresh-visit";
import { LazyReturns } from "@/components/lesson/lazy-returns";
import { getCompanyPath } from "@/lib/company-paths";
import { getReturns } from "@/lib/my-learning";
import { missing } from "@/lib/ready-or-missing";
import { DrawnMath } from "@zoonk/learn/rich-text/drawn-math";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { redirect } from "@zoonk/learner-web/i18n/navigation";
import { LessonPlayerSkeleton } from "@zoonk/learner-web/lesson/lesson-player-skeleton";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/again">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return {
    title: t({
      description: "Title of a few questions somebody got wrong on an earlier day.",
      message: "To see again",
    }),
  };
}

async function Returns({ params }: Pick<Props, "params">) {
  const { company } = await params;
  const [locale, seen] = await Promise.all([getAppLocale(), getReturns(company)]);

  if (seen.status !== "ready") {
    return missing();
  }

  if (seen.data.questions.length === 0) {
    redirect({ href: getCompanyPath(company), locale });
  }

  return (
    <DrawnMath content={seen.data.questions}>
      <FreshVisit>
        <LazyReturns company={company} {...seen.data} />
      </FreshVisit>
    </DrawnMath>
  );
}

export default function AgainPage({ params }: Props) {
  return (
    <Suspense fallback={<LessonPlayerSkeleton />}>
      <Returns params={params} />
    </Suspense>
  );
}
