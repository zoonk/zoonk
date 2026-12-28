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
import { getExam } from "@/data/exams/get-exam";
import { countryName } from "@/lib/country-name";
import { languageName } from "@/lib/language-filter";
import { readRecord } from "@/lib/read-record";
import { type Metadata } from "next";
import { Suspense } from "react";
import { ExamPageAction } from "../exam-page-action";
import { ExamActions } from "./exam-actions";
import { ExamBlueprint } from "./exam-blueprint";
import { ExamDaysLookup } from "./exam-days-lookup";
import { ExamEditionHistory } from "./exam-edition-history";
import {
  ExamChecking,
  ExamDetails,
  ExamEditionDates,
  ExamPages,
  ExamTotals,
} from "./exam-overview";
import { ExamSkillGraph } from "./exam-skill-graph";

export const metadata: Metadata = { title: "Exam" };

const EXAM_PARENTS = [{ href: "/exams", label: "Exams" }];

const EXAM_TABS = [
  { label: "Overview", value: "overview" },
  { label: "Blueprint", value: "blueprint" },
  { label: "Skill graph", value: "graph" },
  { label: "Details", value: "details" },
] as const;

export default function ExamDetailPage({ params, searchParams }: PageProps<"/exams/[id]">) {
  return (
    <AdminDetailPage fallback={<RecordStatsSkeleton parents={EXAM_PARENTS} />}>
      <ExamDetailContent params={params} searchParams={searchParams} />
    </AdminDetailPage>
  );
}

async function ExamDetailContent({ params, searchParams }: PageProps<"/exams/[id]">) {
  const [{ id }, query] = await Promise.all([params, searchParams]);

  const exam = await readRecord({ id, load: getExam });

  const tab = readAdminTab({ tabs: EXAM_TABS, value: query.tab });

  return (
    <>
      <AdminDetailHeader
        actions={
          <>
            <ExamPageAction exam={exam} size="bar" />
            <ExamActions
              examId={exam.id}
              examName={exam.name}
              hasNotice={Boolean(exam.source)}
              hasSkillGraph={Boolean(exam.skillGraph)}
            />
          </>
        }
        facts={[exam.board, exam.role, countryName(exam.country), languageName(exam.language)]}
        parents={EXAM_PARENTS}
        title={exam.name}
      />

      <AdminDetailBody>
        <AdminRecordTabs current={tab} label="Exam" path={`/exams/${exam.id}`} tabs={EXAM_TABS} />

        {tab === "overview" ? (
          <>
            <ExamTotals exam={exam} />

            <AdminDetailColumns
              aside={
                <>
                  <ExamPages exam={exam} />

                  <ExamChecking exam={exam} />

                  <ExamDaysLookup examBlueprintId={exam.id} />
                </>
              }
            >
              <ExamEditionDates exam={exam} />

              <Suspense fallback={<AdminSectionSkeleton />}>
                <ExamEditionHistory examBlueprintId={exam.id} />
              </Suspense>
            </AdminDetailColumns>
          </>
        ) : null}

        {tab === "blueprint" ? <ExamBlueprint exam={exam} /> : null}
        {tab === "graph" ? <ExamSkillGraph exam={exam} showAll={query.all === "1"} /> : null}

        {tab === "details" ? (
          <AdminDetailColumns
            aside={
              <>
                <WrittenBySection provenance={exam} title="Blueprint written by" />
                {exam.skillGraph ? (
                  <WrittenBySection provenance={exam.skillGraph} title="Skill graph written by" />
                ) : null}
              </>
            }
          >
            <ExamDetails exam={exam} />
          </AdminDetailColumns>
        ) : null}
      </AdminDetailBody>
    </>
  );
}
