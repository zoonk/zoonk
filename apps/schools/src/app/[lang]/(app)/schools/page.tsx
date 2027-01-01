import { SchoolOnly } from "@/components/app/school-only";
import { ListSkeleton } from "@/components/student-app/list-skeleton";
import { AskedSchools } from "@/components/town/asked-schools";
import { SchoolsMenu } from "@/components/town/schools-menu";
import { AddSchoolsLink, readTown } from "@/components/town/town-day";
import { TownSchools } from "@/components/town/town-schools";
import { canAddSchools } from "@/lib/can-open";
import { type CurrentSchool, getCurrentSchool } from "@/lib/current-school";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Schools") };
}

/** Whoever adds schools also signs for the town and invites who runs each. */
async function Menu() {
  const current = await getCurrentSchool();
  return current && canAddSchools(current.areas) ? <SchoolsMenu /> : null;
}

async function Add() {
  const current = await getCurrentSchool();
  return current && canAddSchools(current.areas) ? <AddSchoolsLink /> : null;
}

/** Every school of a town by name, with what each needs its office for, and the ones that didn't answer yet. */
async function Schools(current: CurrentSchool) {
  const [t, town] = await Promise.all([getExtracted(), readTown(current)]);
  const asks = (town?.start?.asks ?? []).filter(({ by }) => !by);
  const waiting = town?.start?.waiting ?? [];

  return (
    <>
      {town?.schools ? (
        <TownSchools
          town={town.schools}
          uninvitedIds={waiting
            .filter(({ invited, isAsked }) => !invited && !isAsked)
            .map(({ id }) => id)}
        />
      ) : (
        <p className="text-muted-foreground text-sm">
          {t({ description: "A town that added none of its schools.", message: "No schools yet" })}
        </p>
      )}
      {asks.length > 0 && <AskedSchools asks={asks} />}
    </>
  );
}

export default async function SchoolsPage() {
  const t = await getExtracted();

  return (
    <PlaceChildPage
      action={
        <Suspense fallback={null}>
          <Add />
        </Suspense>
      }
      actions={
        <Suspense fallback={null}>
          <Menu />
        </Suspense>
      }
      back={{ href: "/today", label: t("Today") }}
      title={t("Schools")}
    >
      <Suspense fallback={<ListSkeleton />}>
        <SchoolOnly can={(_areas, { kind }) => kind === "network"} next="/schools">
          {(current) => <Schools {...current} />}
        </SchoolOnly>
      </Suspense>
    </PlaceChildPage>
  );
}
