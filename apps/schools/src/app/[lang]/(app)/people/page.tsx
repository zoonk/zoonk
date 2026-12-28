import { SchoolRootPage } from "@/components/app/school-page";
import { SignInGate } from "@/components/app/sign-in-gate";
import { AddPeople } from "@/components/people/add-people";
import { type PeopleKind, PeopleList } from "@/components/people/people-list";
import { getPeoplePath } from "@/components/people/people-path";
import { PeopleSearch } from "@/components/people/people-search";
import { UndoImport } from "@/components/people/undo-import";
import { getCurrentSchool } from "@/lib/current-school";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getSetupPath } from "@/lib/setup-paths";
import { getSignedInPerson } from "@/lib/signed-in-person";
import { getLastImport } from "@zoonk/core/schools/imports/get-import";
import { getClassChoices, getPeople } from "@zoonk/core/schools/people/get-people";
import { type MySchool } from "@zoonk/core/schools/schools/my-schools";
import { PageTab, PageTabs } from "@zoonk/learn/_components/page-tabs";
import { LearnLink } from "@zoonk/learn/learn-link";
import { buttonVariants } from "@zoonk/ui/components/button";
import {
  Empty,
  EmptyContent,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@zoonk/ui/components/empty";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { UsersIcon } from "lucide-react";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/people">;

const PAGE = 60;
const SKELETON_ROWS = 8;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t({ id: "schoolPeople", message: "People" }) };
}

function readKind(show: unknown): PeopleKind {
  return show === "families" || show === "staff" ? show : "students";
}

async function Undo({ schoolId }: { schoolId: string }) {
  const last = await getLastImport({ schoolId });

  return last.status === "ready" && last.data ? (
    <UndoImport last={last.data} schoolId={schoolId} />
  ) : null;
}

async function Add({ mayInvite, school }: { mayInvite: boolean; school: MySchool }) {
  const classes = await getClassChoices({ schoolId: school.id });

  return classes.status === "ready" ? (
    <AddPeople classes={classes.data} mayInvite={mayInvite} school={school} />
  ) : null;
}

async function NobodyHere({ query }: { query: string }) {
  const t = await getExtracted();

  return (
    <p className="text-muted-foreground text-sm" role="status">
      {query ? t("Nobody by that name or number") : t("No students yet")}
    </p>
  );
}

async function People({ searchParams }: Pick<Props, "searchParams">) {
  const [t, params, person, current] = await Promise.all([
    getExtracted(),
    searchParams,
    getSignedInPerson(),
    getCurrentSchool(),
  ]);

  if (!person) {
    return <SignInGate next="/people" />;
  }

  if (!current?.areas.people) {
    notFound();
  }

  const schoolId = current.school.id;
  const kind = readKind(params.show);
  const query = typeof params.find === "string" ? params.find : "";
  const skip = Number(params.skip) || 0;
  const found = readyOrMissing(await getPeople({ kind, query, schoolId, skip }));
  const { counts, hasMore, people } = found;
  const canChange = current.areas.people === "change";
  const isEmpty = !query && counts.students + counts.families === 0 && counts.staff <= 1;

  if (isEmpty && canChange) {
    return (
      <Empty>
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <UsersIcon aria-hidden="true" />
          </EmptyMedia>
          <EmptyTitle>
            <h2>{t("Nobody’s here yet")}</h2>
          </EmptyTitle>
        </EmptyHeader>
        <EmptyContent>
          <LearnLink className={buttonVariants()} href={getSetupPath(schoolId, "people")}>
            {t("Bring your students")}
          </LearnLink>
        </EmptyContent>
      </Empty>
    );
  }

  const tabs = [
    { count: counts.students, id: "students" as const, label: t("Students") },
    { count: counts.families, id: "families" as const, label: t("Families") },
    { count: counts.staff, id: "staff" as const, label: t("Staff") },
  ].filter((tab) => tab.id === kind || tab.id === "students" || tab.count > 0);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-2">
        <div className="min-w-0 flex-1 basis-full sm:max-w-sm sm:basis-48">
          <PeopleSearch key={kind} kind={kind} query={query} />
        </div>
        {canChange && <Add mayInvite={current.areas.roles === "change"} school={current.school} />}
        {current.areas.care && (
          <LearnLink
            className={buttonVariants({ variant: "outline" })}
            href={`/people/talks?school=${schoolId}`}
          >
            {t({
              description:
                "Opens the students the school's team talks about in its weekly meeting.",
              message: "To talk about",
            })}
          </LearnLink>
        )}
        {(current.areas.roles === "change" || current.areas.contacts === "change") && (
          <LearnLink className={buttonVariants({ variant: "outline" })} href="/people/invite">
            {t({
              description: "Opens the page that lets staff and families in.",
              message: "Invite",
            })}
          </LearnLink>
        )}
      </div>
      {canChange && <Undo schoolId={schoolId} />}
      <PageTabs label={t({ id: "schoolPeople", message: "People" })}>
        {tabs.map(({ count, id, label }) => (
          <PageTab
            count={count}
            current={id === kind}
            href={getPeoplePath({ kind: id, query })}
            key={id}
          >
            {label}
          </PageTab>
        ))}
      </PageTabs>
      {people.length > 0 ? (
        <PeopleList kind={kind} people={people} />
      ) : (
        <NobodyHere query={query} />
      )}
      {(skip > 0 || hasMore) && (
        <nav className="flex justify-between gap-2">
          {skip > 0 ? (
            <LearnLink
              className={buttonVariants({ variant: "outline" })}
              href={getPeoplePath({ kind, query, skip: Math.max(0, skip - PAGE) })}
            >
              {t("Previous")}
            </LearnLink>
          ) : (
            <span />
          )}
          {hasMore && (
            <LearnLink
              className={buttonVariants({ variant: "outline" })}
              href={getPeoplePath({ kind, query, skip: skip + PAGE })}
            >
              {t({
                description:
                  "[navigation-action] Goes to the next one of a list, a class or a lesson.",
                message: "Next",
              })}
            </LearnLink>
          )}
        </nav>
      )}
    </div>
  );
}

function PeopleSkeleton() {
  return (
    <div aria-hidden="true" className="flex flex-col gap-6">
      <Skeleton className="h-9 w-full rounded-lg sm:max-w-sm" />
      <Skeleton className="h-7 w-64 rounded-md" />
      <div className="flex flex-col gap-3">
        {Array.from({ length: SKELETON_ROWS }, (_, index) => (
          <div className="flex h-11 items-center gap-3" key={index}>
            <Skeleton className="size-8 rounded-full" />
            <Skeleton className="h-4 w-40 rounded-sm" />
          </div>
        ))}
      </div>
    </div>
  );
}

export default async function PeoplePage({ searchParams }: Props) {
  const t = await getExtracted();

  return (
    <SchoolRootPage title={t({ id: "schoolPeople", message: "People" })}>
      <Suspense fallback={<PeopleSkeleton />}>
        <People searchParams={searchParams} />
      </Suspense>
    </SchoolRootPage>
  );
}
