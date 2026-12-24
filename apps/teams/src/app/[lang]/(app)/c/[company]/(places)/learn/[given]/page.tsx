import { CourseBar, CourseFacts, GivenCourse } from "@/components/given/given-course";
import { getCompanyPath } from "@/lib/company-paths";
import { getGivenCourse } from "@/lib/my-learning";
import { RowsSkeleton } from "@zoonk/learn/_components/rows-skeleton";
import { PendingTitle, PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/learn/[given]">;

async function readCourse({ params }: Pick<Props, "params">) {
  const { company, given: givenId } = await params;
  return { company, seen: await getGivenCourse({ company, givenId }) };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const [t, { seen }] = await Promise.all([getExtracted(), readCourse({ params })]);

  return {
    title:
      seen.status === "ready"
        ? seen.data.title
        : t({
            description: "[lesson-course] A company's course of lessons.",
            id: "lessonCourse",
            message: "Course",
          }),
  };
}

async function CourseTaken({ params }: Pick<Props, "params">) {
  const [t, { company, seen }] = await Promise.all([getExtracted(), readCourse({ params })]);

  if (seen.status !== "ready") {
    notFound();
  }

  return (
    <PlaceChildPage
      back={{ href: getCompanyPath(company, "/courses"), label: t("Courses") }}
      bar={<CourseBar company={company} {...seen.data} />}
      subtitle={<CourseFacts {...seen.data} />}
      title={seen.data.title}
    >
      <GivenCourse company={company} {...seen.data} />
    </PlaceChildPage>
  );
}

async function CourseOnItsWay({ params }: Pick<Props, "params">) {
  const [t, { company }] = await Promise.all([getExtracted(), params]);

  return (
    <PlaceChildPage
      back={{ href: getCompanyPath(company, "/courses"), label: t("Courses") }}
      title={<PendingTitle />}
    >
      <RowsSkeleton />
    </PlaceChildPage>
  );
}

export default function CoursePage({ params }: Props) {
  return (
    <Suspense
      fallback={
        <Suspense fallback={null}>
          <CourseOnItsWay params={params} />
        </Suspense>
      }
    >
      <CourseTaken params={params} />
    </Suspense>
  );
}
