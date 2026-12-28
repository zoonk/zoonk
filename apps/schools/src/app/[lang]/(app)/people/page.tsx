import { SchoolRootPage } from "@/components/app/school-page";
import { SignInGate } from "@/components/app/sign-in-gate";
import { InviteSomeone } from "@/components/invite/invite-someone";
import { AddPeople } from "@/components/people/add-people";
import { type PeopleKind, PeopleList } from "@/components/people/people-list";
import { getPeoplePath } from "@/components/people/people-path";
import { PeopleSearch } from "@/components/people/people-search";
import { getCurrentSchool } from "@/lib/current-school";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getSetupPath } from "@/lib/setup-paths";
import { getSignedInPerson } from "@/lib/signed-in-person";
import { getTeachingChoices } from "@zoonk/core/schools/classes/get-classes";
import { getLastImport } from "@zoonk/core/schools/imports/get-import";
import { getJoinAsks } from "@zoonk/core/schools/invitations/get-join-asks";
import { getClassChoices, getPeople } from "@zoonk/core/schools/people/get-people";
import { getRoles, getStaffToInvite } from "@zoonk/core/schools/roles/get-access";
import { type MySchool } from "@zoonk/core/schools/schools/my-schools";
import { ListGroup, ListRowIconLink } from "@zoonk/learn/_components/list-group";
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
import { HandIcon, MailIcon, UsersIcon } from "lucide-react";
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

type Areas = NonNullable<Awaited<ReturnType<typeof getCurrentSchool>>>["areas"];
type Shown = { areas: Areas; school: MySchool };

async function StudentActions({ areas, school }: Shown) {
  const { id: schoolId } = school;

  const [t, classes, last] = await Promise.all([
    getExtracted(),
    getClassChoices({ schoolId }),
    getLastImport({ schoolId }),
  ]);

  return (
    <>
      {areas.care && (
        <LearnLink
          className={buttonVariants({ size: "lg", variant: "outline" })}
          href={`/people/talks?school=${schoolId}`}
        >
          {t({
            description: "Opens the students the school's team talks about in its weekly meeting.",
            message: "To talk about",
          })}
        </LearnLink>
      )}
      {areas.people === "change" && classes.status === "ready" && (
        <AddPeople
          classes={classes.data}
          last={last.status === "ready" ? last.data : null}
          school={school}
        />
      )}
    </>
  );
}

async function StaffActions({ school, startsOpen }: { school: MySchool; startsOpen: boolean }) {
  const { id: schoolId } = school;

  const [choices, roles] = await Promise.all([
    getTeachingChoices({ schoolId }),
    getRoles({ schoolId }),
  ]);

  return roles.status === "ready" ? (
    <InviteSomeone
      choices={choices.status === "ready" ? choices.data.classes : []}
      roles={roles.data.roles.map(({ name, reach, role }) => ({ name, reach, role }))}
      schoolId={schoolId}
      startsOpen={startsOpen}
    />
  ) : null;
}

/** What can be done with the list that's open, and with no other. */
async function Actions({
  areas,
  kind,
  school,
  startsOpen,
}: Shown & { kind: PeopleKind; startsOpen: boolean }) {
  if (kind === "students") {
    return <StudentActions areas={areas} school={school} />;
  }

  if (kind === "staff") {
    return areas.roles === "change" && <StaffActions school={school} startsOpen={startsOpen} />;
  }

  const t = await getExtracted();

  return (
    areas.contacts === "change" && (
      <LearnLink
        className={buttonVariants({ size: "lg", variant: "outline" })}
        href="/people/invite?for=families"
      >
        {t({ description: "Opens the page that lets staff and families in.", message: "Invite" })}
      </LearnLink>
    )
  );
}

/** The staff who can't get in yet, for whoever invites them. */
async function readNotIn({ areas, school }: Shown) {
  const notIn = areas.roles === "change" ? await getStaffToInvite({ schoolId: school.id }) : null;

  if (notIn?.status !== "ready") {
    return null;
  }

  const invited = notIn.data.filter(({ until }) => until !== null);

  return {
    invited: new Set(invited.map(({ personId }) => personId)),
    uninvited: notIn.data.length - invited.length,
  };
}

/** Several who can't get in yet are invited together, and whoever asked to join waits for an answer. */
async function StaffWaiting({ schoolId, uninvited }: { schoolId: string; uninvited: number }) {
  const [t, asks] = await Promise.all([getExtracted(), getJoinAsks({ schoolId })]);

  if (asks.length === 0 && uninvited === 0) {
    return null;
  }

  return (
    <ListGroup>
      {asks.length > 0 && (
        <ListRowIconLink
          href="/people/invite"
          icon={<HandIcon />}
          title={t("{count, plural, one {# person asked to join} other {# people asked to join}}", {
            count: asks.length,
          })}
        />
      )}
      {uninvited > 0 && (
        <ListRowIconLink
          href="/people/invite"
          icon={<MailIcon />}
          title={t(
            "{count, plural, one {Invite # person who can’t get in yet} other {Invite # people who can’t get in yet}}",
            { count: uninvited },
          )}
        />
      )}
    </ListGroup>
  );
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
  const waiting = kind === "staff" ? await readNotIn(current) : null;
  const isEmpty = !query && kind === "students" && counts.students + counts.families === 0;

  if (isEmpty && canChange && counts.staff <= 1) {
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
  ].filter((tab) => tab.id === kind || tab.id !== "families" || tab.count > 0);

  return (
    <div className="flex flex-col gap-6">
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
      <div className="flex flex-wrap items-center gap-2">
        <div className="min-w-0 flex-1 basis-44 sm:me-auto sm:max-w-sm">
          <PeopleSearch key={kind} kind={kind} query={query} />
        </div>
        <div className="flex flex-wrap gap-2 empty:hidden">
          <Actions
            areas={current.areas}
            key={kind}
            kind={kind}
            school={current.school}
            startsOpen={params.invite !== undefined}
          />
        </div>
      </div>
      {waiting && !query && <StaffWaiting schoolId={schoolId} uninvited={waiting.uninvited} />}
      {people.length > 0 ? (
        <PeopleList invited={waiting?.invited} kind={kind} people={people} />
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
