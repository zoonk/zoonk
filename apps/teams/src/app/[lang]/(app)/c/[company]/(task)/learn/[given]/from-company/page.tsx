import { FreshVisit } from "@/components/app/fresh-visit";
import { findNext } from "@/components/given/find-next";
import { PracticeSkeleton } from "@/components/practice/practice-skeleton";
import { CompanyWords } from "@/components/required/company-words";
import { getGivenPath, getLessonPath } from "@/lib/learn-paths";
import { getGivenCourse } from "@/lib/my-learning";
import { missing } from "@/lib/ready-or-missing";
import { getFinishPath } from "@/lib/required-paths";
import { getCompanyWords } from "@/lib/required-reads";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { redirect } from "@zoonk/learner-web/i18n/navigation";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/learn/[given]/from-company">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return {
    title: t({
      description:
        "Over what a company wrote for its people about a course, such as who to tell and where the exits are.",
      message: "From your company",
    }),
  };
}

/** Whoever opens it early goes back to the lessons, and whoever comes to it after them goes on to what's next. */
async function findAfter({ company, givenId }: { company: string; givenId: string }) {
  const seen = await getGivenCourse({ company, givenId });

  if (seen.status !== "ready") {
    return missing();
  }

  const { lessons, waitsFor } = seen.data;

  if (waitsFor[0] !== "companyWords") {
    return getGivenPath(company, givenId);
  }

  const next = findNext(lessons);

  return next
    ? getLessonPath({ company, givenId, lessonId: next.id })
    : getFinishPath(company, givenId);
}

async function Words({ params }: Pick<Props, "params">) {
  const { company, given: givenId } = await params;

  const [after, words] = await Promise.all([
    findAfter({ company, givenId }),
    getCompanyWords(company, givenId),
  ]);

  if (!words.hash) {
    return redirect({ href: after, locale: await getAppLocale() });
  }

  return (
    <FreshVisit>
      <CompanyWords
        after={after}
        company={company}
        hash={words.hash}
        words={words}
        workId={givenId}
      />
    </FreshVisit>
  );
}

export default function CompanyWordsPage({ params }: Props) {
  return (
    <Suspense fallback={<PracticeSkeleton />}>
      <Words params={params} />
    </Suspense>
  );
}
