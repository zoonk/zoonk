import { SchoolOnly } from "@/components/app/school-only";
import { AskedToJoin } from "@/components/invite/asked-to-join";
import { EveryoneIsIn } from "@/components/invite/everyone-is-in";
import { InviteFamilies } from "@/components/invite/invite-families";
import { InviteStaff } from "@/components/invite/invite-staff";
import { CircleRow } from "@/components/school/circle-row";
import { type getCurrentSchool } from "@/lib/current-school";
import { readId } from "@/lib/read-query";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getTeachingChoices } from "@zoonk/core/schools/classes/get-classes";
import { getJoinAsks } from "@zoonk/core/schools/invitations/get-join-asks";
import {
  getClassFamilies,
  getFamiliesLeft,
  getRoles,
  getStaffToInvite,
} from "@zoonk/core/schools/roles/get-access";
import { type MySchool } from "@zoonk/core/schools/schools/my-schools";
import { PendingTitle, PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/people/invite">;
type Areas = NonNullable<Awaited<ReturnType<typeof getCurrentSchool>>>["areas"];

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Invite people") };
}

async function Asked({ askedId, schoolId }: { askedId: string | undefined; schoolId: string }) {
  const [asks, choices, roles] = await Promise.all([
    getJoinAsks({ schoolId }),
    getTeachingChoices({ schoolId }),
    getRoles({ schoolId }),
  ]);

  return asks.length > 0 && roles.status === "ready" ? (
    <AskedToJoin
      askedId={askedId}
      asks={asks}
      choices={choices.status === "ready" ? choices.data.classes : []}
      // Who helps one student is given from that student.
      jobs={roles.data.roles.filter(({ reach }) => reach !== "students")}
      key={askedId}
      schoolId={schoolId}
    />
  ) : null;
}

/** Everyone on the staff who can't get in yet, such as after a list of forty teachers. */
async function Staff({ school }: { school: MySchool }) {
  const staff = readyOrMissing(await getStaffToInvite({ schoolId: school.id }));

  return staff.length > 0 ? (
    <InviteStaff school={school} schoolId={school.id} staff={staff} />
  ) : (
    <EveryoneIsIn />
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
  const students = readyOrMissing(await getClassFamilies({ classId }));

  return (
    <InviteFamilies
      classId={classId}
      className={className}
      key={classId}
      school={school}
      students={students}
    />
  );
}

/** Each class with how many of its families aren't in, opened on the first that has any. */
async function FamiliesByClass({
  classId,
  school,
}: {
  classId: string | undefined;
  school: MySchool;
}) {
  const [t, found] = await Promise.all([getExtracted(), getFamiliesLeft({ schoolId: school.id })]);
  const classes = found.status === "ready" ? found.data : [];

  const current =
    classes.find(({ id }) => id === classId) ??
    classes.find(({ notIn }) => notIn > 0) ??
    classes[0];

  return current ? (
    <>
      {classes.length > 1 && (
        <CircleRow
          classes={classes.map(({ id, name, notIn }) => ({
            count: {
              label: t({
                description:
                  "Said by a screen reader after a class's name: how many of its families nobody let in yet.",
                message:
                  "{count, plural, one {, # family to invite} other {, # families to invite}}",
                values: { count: notIn },
              }),
              value: notIn,
            },
            href: `/people/invite?class=${id}`,
            id,
            name,
          }))}
          pickedId={current.id}
        />
      )}
      <Families classId={current.id} className={current.name} school={school} />
    </>
  ) : (
    <p className="text-muted-foreground text-sm" role="status">
      {t("No students yet")}
    </p>
  );
}

const isForFamilies = (params: Awaited<Props["searchParams"]>) =>
  params.for === "families" || params.class !== undefined;

/** The staff for whoever gives jobs, or each class's families for whoever keeps them. */
async function Invite({
  areas,
  school,
  searchParams,
}: Pick<Props, "searchParams"> & { areas: Areas; school: MySchool }) {
  const params = await searchParams;

  const canInviteFamilies =
    areas.contacts === "change" && school.keepsRecords && school.hasFamilies;

  if (canInviteFamilies && (isForFamilies(params) || areas.roles !== "change")) {
    return <FamiliesByClass classId={readId(params.class)} school={school} />;
  }

  if (areas.roles !== "change") {
    notFound();
  }

  return (
    <>
      <Asked askedId={readId(params.ask)} schoolId={school.id} />
      <Staff school={school} />
    </>
  );
}

async function Title({ searchParams }: Pick<Props, "searchParams">) {
  const [t, params] = await Promise.all([getExtracted(), searchParams]);
  return isForFamilies(params) ? t("Invite families") : t("Invite staff");
}

export default async function InvitePage({ searchParams }: Props) {
  const t = await getExtracted();

  return (
    <PlaceChildPage
      back={{
        href: "/people",
        label: t({
          description: "[school] Everybody at a school: its classes, students, families and staff.",
          message: "School",
        }),
      }}
      measure="column"
      title={
        <Suspense fallback={<PendingTitle />}>
          <Title searchParams={searchParams} />
        </Suspense>
      }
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
