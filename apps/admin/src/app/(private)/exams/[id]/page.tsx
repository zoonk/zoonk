import {
  AdminDetailBody,
  AdminDetailHeader,
  AdminDetailHeaderSkeleton,
  AdminDetailPage,
} from "@/components/admin-detail";
import { AdminSectionSkeleton } from "@/components/admin-section";
import { getExam } from "@/data/exams/get-exam";
import { countryName } from "@/lib/country-name";
import { readRecord } from "@/lib/read-record";
import { type Metadata } from "next";
import { redirect } from "next/navigation";
import { ExamPageAction } from "../exam-page-action";
import { ExamPages } from "../exam-pages";
import { ExamJobs } from "./exam-jobs";
import { ExamMenu } from "./exam-menu";

export const metadata: Metadata = { title: "Exam" };

const EXAM_PARENTS = [{ href: "/exams", label: "Exams" }];

export default function ExamDetailPage({ params }: PageProps<"/exams/[id]">) {
  return (
    <AdminDetailPage fallback={<ExamDetailSkeleton />}>
      <ExamDetailContent params={params} />
    </AdminDetailPage>
  );
}

/** An exam with one notice has nothing to choose between, so it opens there. */
async function ExamDetailContent({ params }: Pick<PageProps<"/exams/[id]">, "params">) {
  const { id } = await params;
  const exam = await readRecord({ id, load: getExam });
  const [only, ...others] = exam.readings;

  if (only && others.length === 0) {
    redirect(`/exams/jobs/${only.id}`);
  }

  return (
    <>
      <AdminDetailHeader
        actions={
          exam.pages.some((page) => page.isPublished) ? null : (
            <ExamPageAction exam={exam} size="bar" />
          )
        }
        facts={[countryName(exam.country), `${exam.goals} ${exam.goals === 1 ? "goal" : "goals"}`]}
        menu={exam.ownerId ? null : <ExamMenu examId={exam.id} examName={exam.name} />}
        parents={EXAM_PARENTS}
        title={exam.name}
      />

      <AdminDetailBody>
        <ExamJobs exam={exam} />
        <ExamPages pages={exam.pages} />
      </AdminDetailBody>
    </>
  );
}

function ExamDetailSkeleton() {
  return (
    <>
      <AdminDetailHeaderSkeleton actions="buttons" parents={EXAM_PARENTS} />

      <AdminDetailBody>
        <AdminSectionSkeleton rows={3} />
        <AdminSectionSkeleton rows={1} />
      </AdminDetailBody>
    </>
  );
}
