import { SchoolOnly } from "@/components/app/school-only";
import { getKindPicture } from "@/components/look/kind-stickers";
import { SchoolCover } from "@/components/look/school-cover";
import { AddLink } from "@/components/school/add-link";
import { StaffTiles } from "@/components/school/staff-tiles";
import { type CurrentSchool, getCurrentSchool } from "@/lib/current-school";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getJoinAsks } from "@zoonk/core/schools/invitations/get-join-asks";
import { getPeople } from "@zoonk/core/schools/people/get-people";
import { getStaffToInvite } from "@zoonk/core/schools/roles/get-access";
import { CoverShelf } from "@zoonk/learn/_components/cover";
import { CoverFaces } from "@zoonk/learn/_components/cover-faces";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Staff") };
}

/** Whoever says they work here comes first, and then everybody who can't get in yet, invited together. */
async function StaffOut({ schoolId }: { schoolId: string }) {
  const [t, asks, left] = await Promise.all([
    getExtracted(),
    getJoinAsks({ schoolId }),
    getStaffToInvite({ schoolId }),
  ]);

  const [first] = asks;
  const uninvited = left.status === "ready" ? left.data.filter(({ until }) => until === null) : [];

  if (first) {
    return (
      <CoverShelf>
        <SchoolCover
          actions={
            <EnterLink
              href={asks.length === 1 ? `/people/invite?ask=${first.id}` : "/people/invite"}
              size="lg"
            >
              {t({
                description:
                  "[button] Opens who says they work at a school, to let them in or not.",
                message: "{count, plural, one {Answer {name}} other {See who}}",
                values: { count: asks.length, name: first.name },
              })}
            </EnterLink>
          }
          art={<CoverFaces people={asks} />}
          ground="needed"
          title={t({
            description: "People who say they work at this school and ask to get in.",
            message:
              "{count, plural, one {{name} wants to join} other {{count, number} people want to join}}",
            values: { count: asks.length, name: first.name },
          })}
        />
      </CoverShelf>
    );
  }

  return uninvited.length > 0 ? (
    <CoverShelf>
      <SchoolCover
        actions={
          <EnterLink href="/people/invite" size="lg">
            {t({
              description: "[button] Opens the staff of a school who have no way in yet.",
              message: "{count, plural, one {Invite # person} other {Invite # people}}",
              values: { count: uninvited.length },
            })}
          </EnterLink>
        }
        picture={getKindPicture("message")}
        title={t({
          description: "Staff of a school who have no way in yet.",
          message:
            "{count, plural, one {# person can’t get in yet} other {# people can’t get in yet}}",
          values: { count: uninvited.length },
        })}
      />
    </CoverShelf>
  ) : null;
}

async function Staff({ areas, school: { id: schoolId } }: CurrentSchool) {
  const { people } = readyOrMissing(
    await getPeople({ kind: "staff", query: "", schoolId, skip: 0 }),
  );

  return (
    <>
      {areas.roles === "change" && (
        <Suspense fallback={null}>
          <StaffOut schoolId={schoolId} />
        </Suspense>
      )}
      <StaffTiles people={people} />
    </>
  );
}

async function Add() {
  const current = await getCurrentSchool();
  return current?.areas.roles === "change" ? <AddLink href="/people/add?who=staff" /> : null;
}

export default async function StaffPage() {
  const t = await getExtracted();

  return (
    <PlaceChildPage
      action={
        <Suspense fallback={null}>
          <Add />
        </Suspense>
      }
      back={{
        href: "/people",
        label: t({
          description: "[school] Everybody at a school: its classes, students, families and staff.",
          message: "School",
        }),
      }}
      title={t("Staff")}
    >
      <Suspense fallback={<Skeleton className="h-64 rounded-xl" />}>
        <SchoolOnly can={({ people }) => people !== undefined} next="/people/staff">
          {(current) => <Staff {...current} />}
        </SchoolOnly>
      </Suspense>
    </PlaceChildPage>
  );
}
