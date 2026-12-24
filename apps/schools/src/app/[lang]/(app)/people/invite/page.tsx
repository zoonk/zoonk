import { SchoolOnly } from "@/components/app/school-only";
import { AddStaff } from "@/components/invite/add-staff";
import { InviteFamilies } from "@/components/invite/invite-families";
import { InviteStaff } from "@/components/invite/invite-staff";
import { type ClassChoice } from "@/components/roles/give-role";
import { type getCurrentSchool } from "@/lib/current-school";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getClassChoices, getPeople } from "@zoonk/core/schools/people/get-people";
import {
  getFamiliesToInvite,
  getRoles,
  getStaffToInvite,
} from "@zoonk/core/schools/roles/get-access";
import { type MySchool } from "@zoonk/core/schools/schools/my-schools";
import { PageTab, PageTabs } from "@zoonk/learn/_components/page-tabs";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/people/invite">;
type Areas = NonNullable<Awaited<ReturnType<typeof getCurrentSchool>>>["areas"];

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Invite people") };
}

async function EveryoneIsIn() {
  const t = await getExtracted();

  return (
    <p className="text-muted-foreground text-sm" role="status">
      {t("Everyone here can already log in.")}
    </p>
  );
}

async function Staff({ classes, school }: { classes: readonly ClassChoice[]; school: MySchool }) {
  const { id: schoolId } = school;

  const [staff, seen, everyone] = await Promise.all([
    getStaffToInvite({ schoolId }).then(readyOrMissing),
    getRoles({ schoolId }).then(readyOrMissing),
    getPeople({ kind: "staff", query: "", schoolId, skip: 0 }).then(readyOrMissing),
  ]);

  const add = (
    <AddStaff
      classes={classes}
      roles={seen.roles.map(({ name, reach, role }) => ({ name, reach, role }))}
      schoolId={schoolId}
    />
  );

  return staff.length > 0 ? (
    <InviteStaff school={school} schoolId={schoolId} staff={staff}>
      {add}
    </InviteStaff>
  ) : (
    <>
      {everyone.counts.staff > 1 && <EveryoneIsIn />}
      {add}
    </>
  );
}

async function Families({
  classId,
  className,
  school,
}: {
  classId: string;
  className: string;
  school: MySchool;
}) {
  const families = readyOrMissing(await getFamiliesToInvite({ classId }));

  return families.length > 0 ? (
    <InviteFamilies
      classId={classId}
      className={className}
      families={families}
      key={classId}
      school={school}
    />
  ) : (
    <EveryoneIsIn />
  );
}

/** The staff for whoever gives roles, and each class's families for whoever keeps them. */
async function Invite({
  areas,
  school,
  searchParams,
}: Pick<Props, "searchParams"> & { areas: Areas; school: MySchool }) {
  const [t, params, found] = await Promise.all([
    getExtracted(),
    searchParams,
    getClassChoices({ schoolId: school.id }),
  ]);

  const canInviteFamilies =
    areas.contacts === "change" && school.keepsRecords && found.status === "ready";

  const classes = canInviteFamilies ? found.data : [];
  const canInviteStaff = areas.roles === "change";
  const asked = classes.find(({ id }) => id === params.class);
  const current = asked ?? (canInviteStaff ? undefined : classes[0]);

  return (
    <>
      {classes.length > 0 && (
        <PageTabs label={t("Who to invite")}>
          {canInviteStaff && (
            <PageTab current={!current} href="/people/invite">
              {t("Staff")}
            </PageTab>
          )}
          {classes.map(({ id, name }) => (
            <PageTab current={id === current?.id} href={`/people/invite?class=${id}`} key={id}>
              {t("Families of {className}", { className: name })}
            </PageTab>
          ))}
        </PageTabs>
      )}
      {current ? (
        <Families classId={current.id} className={current.name} school={school} />
      ) : (
        <Staff classes={found.status === "ready" ? found.data : []} school={school} />
      )}
    </>
  );
}

export default async function InvitePage({ searchParams }: Props) {
  const t = await getExtracted();

  return (
    <PlaceChildPage
      back={{ href: "/people", label: t("People") }}
      measure="column"
      title={t("Invite people")}
    >
      <Suspense fallback={<Skeleton className="h-40 w-full rounded-lg" />}>
        <SchoolOnly
          can={({ contacts, roles }) => contacts === "change" || roles === "change"}
          next="/people/invite"
        >
          {({ areas, school }) => (
            <Invite areas={areas} school={school} searchParams={searchParams} />
          )}
        </SchoolOnly>
      </Suspense>
    </PlaceChildPage>
  );
}
