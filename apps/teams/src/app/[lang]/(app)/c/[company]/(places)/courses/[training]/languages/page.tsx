import { CourseLanguages } from "@/components/courses/course-languages";
import { getTraining, getWritingCost } from "@/lib/my-trainings";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getCoursePath } from "@/lib/training-paths";
import { PlaceChildPage, PlaceChildPageSkeleton } from "@zoonk/learn/shell/place-page";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/courses/[training]/languages">;

async function getTitle(): Promise<string> {
  const t = await getExtracted();

  return t({
    description: "[language-list] Title over the languages a course is in.",
    id: "languageList",
    message: "Languages",
  });
}

export async function generateMetadata(): Promise<Metadata> {
  return { title: await getTitle() };
}

async function Languages({ params }: Pick<Props, "params">) {
  const { company, training: trainingId } = await params;

  const [title, training, cost] = await Promise.all([
    getTitle(),
    getTraining({ company, trainingId }).then(readyOrMissing),
    getWritingCost({ company }).then(readyOrMissing),
  ]);

  return (
    <PlaceChildPage
      back={{ href: getCoursePath({ company, trainingId }), label: training.title }}
      title={title}
    >
      <CourseLanguages company={company} cost={cost} training={training} />
    </PlaceChildPage>
  );
}

export default function LanguagesPage({ params }: Props) {
  return (
    <Suspense fallback={<PlaceChildPageSkeleton />}>
      <Languages params={params} />
    </Suspense>
  );
}
