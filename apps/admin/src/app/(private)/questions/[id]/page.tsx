import { AdminAnswerMarkdown } from "@/components/admin-answer-markdown";
import {
  AdminDetailBody,
  AdminDetailColumns,
  AdminDetailHeader,
  AdminDetailHeaderSkeleton,
  AdminDetailPage,
} from "@/components/admin-detail";
import { AdminSection, AdminSectionSkeleton } from "@/components/admin-section";
import { AdminRecordTabs, readAdminTab } from "@/components/admin-tabs";
import { Link } from "@/components/link";
import { StateMark } from "@/components/state-mark";
import { getLessonQuestion } from "@/data/questions/get-lesson-question";
import { getAdminTimeZone } from "@/lib/admin-time-zone";
import { formatDateTime } from "@/lib/format";
import { LINK_CLASS } from "@/lib/link-class";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { cn } from "@zoonk/ui/lib/utils";
import { isUuid } from "@zoonk/utils/uuid";
import { type Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { DismissAiFailureButton } from "../../ai/dismiss-ai-failure-button";
import { QuestionAskedIn, QuestionWrittenBy } from "./question-details";

export const metadata: Metadata = { title: "Buddy question" };

const QUESTION_PARENTS = [{ href: "/questions", label: "Buddy questions" }];

const QUESTION_TABS = [
  { label: "Answer", value: "answer" },
  { label: "Written by", value: "written" },
] as const;

/** An answered question needs no state; one that failed or isn't written yet says so in its place. */
const UNANSWERED_LABELS = {
  failed: "The answer failed",
  pending: "Waiting for its answer",
  running: "Being answered",
} as const;

/** The question and its answer are read as one, so their lines share one length. */
const READING_CLASS = "max-w-2xl text-sm leading-6";

function QuestionText({ question }: { question: string }) {
  return (
    <AdminSection title="Question">
      <p className={cn(READING_CLASS, "wrap-anywhere whitespace-pre-wrap")}>{question}</p>
    </AdminSection>
  );
}

export default function QuestionDetailPage({ params, searchParams }: PageProps<"/questions/[id]">) {
  return (
    <AdminDetailPage>
      <Suspense fallback={<QuestionDetailSkeleton />}>
        <QuestionDetailContent params={params} searchParams={searchParams} />
      </Suspense>
    </AdminDetailPage>
  );
}

async function QuestionDetailContent({ params, searchParams }: PageProps<"/questions/[id]">) {
  const timeZone = await getAdminTimeZone();
  const [{ id }, query] = await Promise.all([params, searchParams]);

  if (!isUuid(id)) {
    notFound();
  }

  const question = await getLessonQuestion(id);

  if (!question) {
    notFound();
  }

  const { user } = question.thread;
  const tab = readAdminTab({ tabs: QUESTION_TABS, value: query.tab });

  return (
    <>
      <AdminDetailHeader
        actions={
          question.status === "failed" && !question.failureDismissedAt ? (
            <DismissAiFailureButton
              label="Dismiss failure"
              run={String(question.generationRevision)}
              size="bar"
              targetId={question.id}
              workflow="lessonQuestion"
            />
          ) : null
        }
        facts={[
          {
            content: (
              <Link className={LINK_CLASS} href={`/users/${user.id}`}>
                {user.email}
              </Link>
            ),
            key: "asker",
          },
          `Asked ${formatDateTime(question.createdAt, { timeZone })}`,
          question.failureDismissedAt &&
            `Dismissed ${formatDateTime(question.failureDismissedAt, { timeZone })}`,
        ]}
        parents={QUESTION_PARENTS}
        title={`Question from ${user.name || user.username || user.email}`}
      />

      <AdminDetailBody>
        <AdminRecordTabs
          current={tab}
          label="Buddy question"
          path={`/questions/${question.id}`}
          tabs={QUESTION_TABS}
        />

        {tab === "answer" ? (
          <AdminDetailColumns aside={<QuestionAskedIn question={question} />}>
            <QuestionText question={question.question} />
            <AdminSection title="The buddy's answer">
              {question.status === "completed" ? null : (
                <StateMark state={question.status}>{UNANSWERED_LABELS[question.status]}</StateMark>
              )}
              {question.answer ? (
                <div className={cn(READING_CLASS, "flex flex-col gap-3")}>
                  <AdminAnswerMarkdown answer={question.answer} />
                </div>
              ) : null}
            </AdminSection>
          </AdminDetailColumns>
        ) : null}

        {tab === "written" ? (
          <>
            <QuestionText question={question.question} />
            <QuestionWrittenBy question={question} />
          </>
        ) : null}
      </AdminDetailBody>
    </>
  );
}

function QuestionDetailSkeleton() {
  return (
    <>
      <AdminDetailHeaderSkeleton parents={QUESTION_PARENTS} />

      <AdminDetailBody>
        <AdminSectionSkeleton>
          <div className="flex max-w-3xl flex-col gap-2">
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-4/5" />
          </div>
        </AdminSectionSkeleton>
      </AdminDetailBody>
    </>
  );
}
