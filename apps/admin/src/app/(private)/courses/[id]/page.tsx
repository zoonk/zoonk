import {
  AdminDetailBody,
  AdminDetailHeader,
  AdminDetailHeaderSkeleton,
  AdminDetailPage,
} from "@/components/admin-detail";
import { AdminSectionSkeleton } from "@/components/admin-section";
import { getCourse } from "@/data/courses/get-course";
import { languagePairName } from "@/lib/language-filter";
import { readRecord } from "@/lib/read-record";
import { type Metadata } from "next";
import { Suspense } from "react";
import { CourseCurriculum } from "./course-curriculum";
import { CourseEditButton } from "./course-edit-button";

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
          <CourseEditButton
            course={{
              id: course.id,
              isTraining: course.isTraining,
              slug: course.slug,
              title: course.title,
            }}
          />
        }
        facts={[
          languagePairName(course),
          course.isPublished ? "Published" : "Hidden from learners",
          course.visibility === "private" && "Private",
          course.isTraining && "Offered to teachers",
        ]}
        parents={COURSE_PARENTS}
        title={course.title}
      />

      <AdminDetailBody>
        <Suspense fallback={<AdminSectionSkeleton description />}>
          <CourseCurriculum courseId={course.id} />
        </Suspense>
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
