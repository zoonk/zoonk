import { FreshVisit } from "@/components/app/fresh-visit";
import { CourseChanges } from "@/components/courses/course-changes";
import { getCompanyPath } from "@/lib/company-paths";
import { getCourseChanges, getWritingCost } from "@/lib/my-trainings";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { PlaceChildPage, PlaceChildPageSkeleton } from "@zoonk/learn/shell/place-page";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/courses/[training]/changes">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("What changed") };
}

async function Changes({ params }: Pick<Props, "params">) {
  const [t, { company, training: trainingId }] = await Promise.all([getExtracted(), params]);

  const [seen, cost] = await Promise.all([
    getCourseChanges({ company, trainingId }).then(readyOrMissing),
    getWritingCost(company).then(readyOrMissing),
  ]);

  return (
    <PlaceChildPage
      back={{ href: getCompanyPath(company, "/courses"), label: t("Courses") }}
      title={seen.title}
    >
      <FreshVisit>
        <CourseChanges company={company} cost={cost} seen={seen} trainingId={trainingId} />
      </FreshVisit>
    </PlaceChildPage>
  );
}

export default async function ChangesPage({ params }: Props) {
  const t = await getExtracted();

  return (
    <Suspense fallback={<PlaceChildPageSkeleton back={t("Courses")} />}>
      <Changes params={params} />
    </Suspense>
  );
}
