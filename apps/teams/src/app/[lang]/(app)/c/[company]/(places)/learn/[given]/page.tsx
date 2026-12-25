import { CourseFacts } from "@/components/given/course-facts";
import { CourseBar, GivenCourse } from "@/components/given/given-course";
import { getCompanyPath } from "@/lib/company-paths";
import { getGivenCourse } from "@/lib/my-learning";
import { missing } from "@/lib/ready-or-missing";
import { PlaceChildPage, PlaceChildPageSkeleton } from "@zoonk/learn/shell/place-page";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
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
    return missing();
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

export default async function CoursePage({ params }: Props) {
  const t = await getExtracted();

  return (
    <Suspense fallback={<PlaceChildPageSkeleton back={t("Courses")} />}>
      <CourseTaken params={params} />
    </Suspense>
  );
}
