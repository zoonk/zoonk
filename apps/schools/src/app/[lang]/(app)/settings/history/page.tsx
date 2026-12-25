import { SchoolOnly } from "@/components/app/school-only";
import { ExportDay } from "@/components/history/export-day";
import { getHistoryPath } from "@/components/history/history-path";
import { HistoryRows } from "@/components/history/history-rows";
import { HistorySearch } from "@/components/history/history-search";
import { SettingsPage } from "@/components/settings/settings-page";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { HISTORY_KINDS, type HistoryKind } from "@zoonk/core/schools/history/see-history";
import { getHistory } from "@zoonk/core/schools/roles/get-access";
import { getSchoolWords } from "@zoonk/core/schools/schools/get-school-words";
import { type MySchool } from "@zoonk/core/schools/schools/my-schools";
import { PageTab, PageTabs } from "@zoonk/learn/_components/page-tabs";
import { LearnLink } from "@zoonk/learn/learn-link";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { buttonVariants } from "@zoonk/ui/components/button";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { isUuid } from "@zoonk/utils/uuid";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/settings/history">;

const ROWS = 8;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return {
    title: t({ description: "Who saw or changed what in a school.", message: "Who did what" }),
  };
}

function isKind(kind: unknown): kind is HistoryKind {
  return typeof kind === "string" && Object.hasOwn(HISTORY_KINDS, kind);
}

async function History({
  school,
  searchParams,
}: Pick<Props, "searchParams"> & { school: MySchool }) {
  const language = await getAppLocale();

  const [t, words, params] = await Promise.all([
    getExtracted(),
    getSchoolWords({ language, schoolId: school.id }),
    searchParams,
  ]);

  const marks = words?.marks ?? "";
  const kind = isKind(params.kind) ? params.kind : null;
  const name = typeof params.find === "string" ? params.find : "";
  const after = isUuid(params.after) ? params.after : null;
  const answer = await getHistory({ after, kind, name, schoolId: school.id });
  const { canExport, hasMore, kinds, languages, rows, timeZone, today } = readyOrMissing(answer);

  const labels: Record<HistoryKind, string> = {
    access: t({ description: "Roles, sign-ins, settings and downloads.", message: "Access" }),
    health: t("Health"),
    marks,
    people: t({ id: "schoolPeople", message: "People" }),
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-2">
        <div className="min-w-0 flex-1 basis-48 sm:max-w-sm">
          <HistorySearch kind={kind} name={name} />
        </div>
        {canExport && <ExportDay schoolId={school.id} today={today} />}
      </div>
      <PageTabs
        label={t({ description: "Who saw or changed what in a school.", message: "Who did what" })}
      >
        <PageTab current={kind === null} href={getHistoryPath({ kind: null, name })}>
          {t("Everything")}
        </PageTab>
        {kinds.map((known) => (
          <PageTab
            current={known === kind}
            href={getHistoryPath({ kind: known, name })}
            key={known}
          >
            {labels[known]}
          </PageTab>
        ))}
      </PageTabs>
      {rows.length > 0 ? (
        <HistoryRows
          languages={languages}
          marks={marks}
          rows={rows}
          school={school.name}
          timeZone={timeZone}
        />
      ) : (
        <p className="text-muted-foreground text-sm" role="status">
          {t({
            description: "The history has nothing of this kind or name.",
            message: "Nothing yet",
          })}
        </p>
      )}
      {hasMore && (
        <LearnLink
          className={buttonVariants({ className: "self-start", variant: "outline" })}
          href={getHistoryPath({ after: rows.at(-1)?.id, kind, name })}
        >
          {t({ description: "Shows what happened before these.", message: "Earlier" })}
        </LearnLink>
      )}
    </div>
  );
}

function HistorySkeleton() {
  return (
    <div aria-hidden="true" className="flex flex-col gap-4">
      {Array.from({ length: ROWS }, (_, index) => (
        <Skeleton className="h-11 w-full rounded-lg" key={index} />
      ))}
    </div>
  );
}

export default async function HistoryPage({ searchParams }: Props) {
  const t = await getExtracted();

  return (
    <SettingsPage
      title={t({ description: "Who saw or changed what in a school.", message: "Who did what" })}
      wide
    >
      <Suspense fallback={<HistorySkeleton />}>
        <SchoolOnly can={({ history }) => history !== undefined} next="/settings/history">
          {({ school }) => <History school={school} searchParams={searchParams} />}
        </SchoolOnly>
      </Suspense>
    </SettingsPage>
  );
}
