import { AdminPage, AdminPageBody, AdminPageHeader, AdminToolbar } from "@/components/admin-page";
import { AdminQuerySelect } from "@/components/admin-query-select";
import { AdminSearch, AdminSearchSkeleton } from "@/components/admin-search";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { type Metadata } from "next";
import { Suspense } from "react";
import { QuestionList, QuestionListSkeleton } from "./question-list";

export const metadata: Metadata = { title: "Buddy questions" };

const EXCLUDED_OPTIONS = [{ label: "Show excluded from analytics", value: "show" }];

export default function QuestionsPage({ searchParams }: PageProps<"/questions">) {
  return (
    <AdminPage>
      <AdminPageHeader title="Buddy questions" />

      <AdminPageBody>
        <AdminToolbar>
          <Suspense fallback={<AdminSearchSkeleton />}>
            <AdminSearch placeholder="Search questions…" />
          </Suspense>

          <Suspense
            fallback={
              <Skeleton className="h-7.5 w-56 rounded-md max-md:h-11 max-md:w-full max-md:rounded-lg" />
            }
          >
            <AdminQuerySelect
              allLabel="Hide excluded from analytics"
              label="People excluded from analytics"
              name="excluded"
              options={EXCLUDED_OPTIONS}
            />
          </Suspense>
        </AdminToolbar>

        <Suspense fallback={<QuestionListSkeleton />}>
          <QuestionList searchParams={searchParams} />
        </Suspense>
      </AdminPageBody>
    </AdminPage>
  );
}
