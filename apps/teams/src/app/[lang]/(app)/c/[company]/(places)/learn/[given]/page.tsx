import { CourseFacts } from "@/components/given/course-facts";
import { GivenCourse } from "@/components/given/given-course";
import { getCompanyPath } from "@/lib/company-paths";
import { getMyCompany } from "@/lib/my-company";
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
  const [t, { company, seen }, mine] = await Promise.all([
    getExtracted(),
    readCourse({ params }),
    getMyCompany(params),
  ]);

  if (seen.status !== "ready") {
    return missing();
  }

  return (
    <PlaceChildPage
      back={{
        href: getCompanyPath(company),
        label: t({ description: "[app-home] The first page of a company's app.", message: "Home" }),
      }}
      subtitle={<CourseFacts {...seen.data} />}
      title={seen.data.title}
    >
      <GivenCourse
        company={company}
        ground={!seen.data.isRequired && mine?.color ? { company: mine.color } : "neutral"}
        {...seen.data}
      />
    </PlaceChildPage>
  );
}

export default async function CoursePage({ params }: Props) {
  const t = await getExtracted();

  return (
    <Suspense
      fallback={
        <PlaceChildPageSkeleton
          back={t({
            description: "[app-home] The first page of a company's app.",
            message: "Home",
          })}
        />
      }
    >
      <CourseTaken params={params} />
    </Suspense>
  );
}
