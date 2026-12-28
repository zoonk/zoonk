import {
  AdminDetailBody,
  AdminDetailHeader,
  AdminDetailHeaderSkeleton,
  AdminDetailPage,
} from "@/components/admin-detail";
import { AdminSectionSkeleton } from "@/components/admin-section";
import { Link } from "@/components/link";
import { getCourse } from "@/data/courses/get-course";
import { getCoursePageUrl } from "@/lib/course-page-url";
import { languagePairName } from "@/lib/language-filter";
import { LINK_CLASS } from "@/lib/link-class";
import { readRecord } from "@/lib/read-record";
import { AI_ORG_SLUG } from "@zoonk/utils/org";
import { type Metadata } from "next";
import { Suspense } from "react";
import { CourseActions } from "./course-actions";
import { CourseCurriculum } from "./course-curriculum";

export const metadata: Metadata = { title: "Course" };

const COURSE_PARENTS = [{ href: "/courses", label: "Courses" }];

export default function CoursePage({ params }: PageProps<"/courses/[id]">) {
  return (
    <AdminDetailPage fallback={<CourseSkeleton />}>
      <CourseContent params={params} />
    </AdminDetailPage>
  );
}

async function CourseContent({ params }: Pick<PageProps<"/courses/[id]">, "params">) {
  const { id } = await params;

  const course = await readRecord({ id, load: getCourse });

  return (
    <>
      <AdminDetailHeader
        actions={
          <CourseActions
            course={{
              id: course.id,
              isTraining: course.isTraining,
              slug: course.slug,
              title: course.title,
            }}
            link={
              course.isPublished && course.organization?.slug === AI_ORG_SLUG
                ? getCoursePageUrl(course)
                : null
            }
          />
        }
        facts={[
          languagePairName(course),
          course.isPublished ? "Published" : "Hidden from learners",
          course.visibility === "private" && "Private",
          course.isTraining && "Offered to teachers",
          course.examBlueprint && {
            content: (
              <Link className={LINK_CLASS} href={`/exams/${course.examBlueprint.id}`}>
                {course.examBlueprint.name}
              </Link>
            ),
            key: "exam",
          },
        ]}
        parents={COURSE_PARENTS}
        title={course.title}
      />

      <AdminDetailBody>
        {!course.examBlueprint && (
          <Suspense fallback={<AdminSectionSkeleton description />}>
            <CourseCurriculum courseId={course.id} />
          </Suspense>
        )}
      </AdminDetailBody>
    </>
  );
}

function CourseSkeleton() {
  return (
    <>
      <AdminDetailHeaderSkeleton actions="buttons" parents={COURSE_PARENTS} />

      <AdminDetailBody>
        <AdminSectionSkeleton description />
      </AdminDetailBody>
    </>
  );
}
