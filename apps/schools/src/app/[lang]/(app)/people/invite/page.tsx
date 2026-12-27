import { SchoolOnly } from "@/components/app/school-only";
import { AddStaff } from "@/components/invite/add-staff";
import { AskedToJoin } from "@/components/invite/asked-to-join";
import { EveryoneIsIn } from "@/components/invite/everyone-is-in";
import { InviteFamilies } from "@/components/invite/invite-families";
import { InviteStaff } from "@/components/invite/invite-staff";
import { type ClassChoice } from "@/components/roles/give-role";
import { type getCurrentSchool } from "@/lib/current-school";
import { readId } from "@/lib/read-query";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getJoinAsks } from "@zoonk/core/schools/invitations/get-join-asks";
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

async function Asked({
  askedId,
  classes,
  schoolId,
}: {
  askedId: string | undefined;
  classes: readonly ClassChoice[];
  schoolId: string;
}) {
  const [asks, roles] = await Promise.all([getJoinAsks({ schoolId }), getRoles({ schoolId })]);

  return asks.length > 0 && roles.status === "ready" ? (
    <AskedToJoin
      askedId={askedId}
      asks={asks}
      classes={classes}
      // Who helps one student is given from that student.
      jobs={roles.data.roles.filter(({ reach }) => reach !== "students")}
      key={askedId}
      schoolId={schoolId}
    />
  ) : null;
}

async function Staff({ classes, school }: { classes: readonly ClassChoice[]; school: MySchool }) {
  const { id: schoolId } = school;

  const [staff, seen, everyone] = await Promise.all([
    getStaffToInvite({ schoolId }).then(readyOrMissing),
    getRoles({ schoolId }).then(readyOrMissing),
    getPeople({ kind: "staff", query: "", schoolId, skip: 0 }).then(readyOrMissing),
  ]);

  return (
    <InviteStaff
      hasOthers={everyone.counts.staff > 1}
      school={school}
      schoolId={schoolId}
      staff={staff}
    >
      <AddStaff
        classes={classes}
        roles={seen.roles.map(({ name, reach, role }) => ({ name, reach, role }))}
        schoolId={schoolId}
      />
    </InviteStaff>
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
    areas.contacts === "change" &&
    school.keepsRecords &&
    school.hasFamilies &&
    found.status === "ready";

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
        <>
          <Asked
            askedId={readId(params.ask)}
            classes={found.status === "ready" ? found.data : []}
            schoolId={school.id}
          />
          <Staff classes={found.status === "ready" ? found.data : []} school={school} />
        </>
      )}
    </>
  );
}

export default async function InvitePage({ searchParams }: Props) {
  const t = await getExtracted();

  return (
    <PlaceChildPage
      back={{ href: "/people", label: t({ id: "schoolPeople", message: "People" }) }}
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
