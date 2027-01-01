import {
  AdminDetailBody,
  AdminDetailColumns,
  AdminDetailHeader,
  AdminDetailPage,
  RecordStatsSkeleton,
} from "@/components/admin-detail";
import { AdminSectionSkeleton } from "@/components/admin-section";
import { AdminRecordTabs, readAdminTab } from "@/components/admin-tabs";
import { WrittenBySection } from "@/components/provenance";
import { type AdminExamJob, getExamJob } from "@/data/exams/get-exam-job";
import { countryName } from "@/lib/country-name";
import { examName } from "@/lib/exam-name";
import { languageName } from "@/lib/language-filter";
import { readRecord } from "@/lib/read-record";
import { type Metadata } from "next";
import { Suspense } from "react";
import { ExamPageAction } from "../../exam-page-action";
import { ExamPages } from "../../exam-pages";
import { ExamActions } from "./exam-actions";
import { ExamBlueprint } from "./exam-blueprint";
import { ExamDaysLookup } from "./exam-days-lookup";
import { ExamEditionHistory } from "./exam-edition-history";
import { ExamChecking, ExamDetails, ExamEditionDates, ExamTotals } from "./exam-overview";
import { ExamSkillGraph } from "./exam-skill-graph";

export const metadata: Metadata = { title: "Exam" };

const EXAM_PARENTS = [{ href: "/exams", label: "Exams" }];

const EXAM_TABS = [
  { label: "Overview", value: "overview" },
  { label: "Blueprint", value: "blueprint" },
  { label: "Skill graph", value: "graph" },
  { label: "Details", value: "details" },
] as const;

export default function ExamJobPage({ params, searchParams }: PageProps<"/exams/jobs/[id]">) {
  return (
    <AdminDetailPage fallback={<RecordStatsSkeleton parents={EXAM_PARENTS} />}>
      <ExamJobContent params={params} searchParams={searchParams} />
    </AdminDetailPage>
  );
}

/** The only one of its exam stands for the exam, so it has the exam's name, page and place in the list. */
function getHeading(job: AdminExamJob) {
  const { board, exam, language, role } = job;
  const shared = [countryName(exam.country), languageName(language)];

  return job.others.length === 0
    ? { facts: [board, role, ...shared], parents: EXAM_PARENTS, title: exam.name }
    : {
        facts: [board, ...shared],
        parents: [...EXAM_PARENTS, { href: `/exams/${exam.id}`, label: exam.name }],
        title: role ?? exam.name,
      };
}

async function ExamJobContent({ params, searchParams }: PageProps<"/exams/jobs/[id]">) {
  const [{ id }, query] = await Promise.all([params, searchParams]);

  const job = await readRecord({ id, load: getExamJob });

  const tab = readAdminTab({ tabs: EXAM_TABS, value: query.tab });
  const isOnly = job.others.length === 0;

  return (
    <>
      <AdminDetailHeader
        {...getHeading(job)}
        actions={
          <>
            {isOnly ? <ExamPageAction exam={job.exam} size="bar" /> : null}
            <ExamActions
              examId={job.exam.id}
              hasNotice={Boolean(job.source)}
              hasSkillGraph={Boolean(job.skillGraph)}
              isOnly={isOnly}
              isShared={job.ownerId === null}
              jobId={job.id}
              name={examName(job)}
              mergeTargets={job.others
                .filter((other) => other.language === job.language)
                .map((other) => ({
                  id: other.id,
                  name: other.role ?? job.exam.name,
                  note: languageName(other.language),
                }))}
            />
          </>
        }
      />

      <AdminDetailBody>
        <AdminRecordTabs
          current={tab}
          label="Exam"
          path={`/exams/jobs/${job.id}`}
          tabs={EXAM_TABS}
        />

        {tab === "overview" ? (
          <>
            <ExamTotals exam={job} />

            <AdminDetailColumns
              aside={
                <>
                  {isOnly ? <ExamPages pages={job.exam.pages} /> : null}

                  <ExamChecking exam={job} />

                  <ExamDaysLookup examBlueprintId={job.id} />
                </>
              }
            >
              <ExamEditionDates exam={job} />

              <Suspense fallback={<AdminSectionSkeleton />}>
                <ExamEditionHistory examBlueprintId={job.id} />
              </Suspense>
            </AdminDetailColumns>
          </>
        ) : null}

        {tab === "blueprint" ? <ExamBlueprint exam={job} /> : null}
        {tab === "graph" ? <ExamSkillGraph exam={job} showAll={query.all === "1"} /> : null}

        {tab === "details" ? (
          <AdminDetailColumns
            aside={
              <>
                <WrittenBySection provenance={job} title="Blueprint written by" />
                {job.skillGraph ? (
                  <WrittenBySection provenance={job.skillGraph} title="Skill graph written by" />
                ) : null}
              </>
            }
          >
            <ExamDetails exam={job} />
          </AdminDetailColumns>
        ) : null}
      </AdminDetailBody>
    </>
  );
}
