import { SchoolOnly } from "@/components/app/school-only";
import { SchoolRootPage } from "@/components/app/school-page";
import { getKindPicture } from "@/components/look/kind-stickers";
import { SchoolCover } from "@/components/look/school-cover";
import { AddLink, canAddAnyone } from "@/components/school/add-link";
import { FindField } from "@/components/school/find-field";
import { SchoolDoors } from "@/components/school/school-doors";
import { type CurrentSchool, getCurrentSchool } from "@/lib/current-school";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getSetupPath } from "@/lib/setup-paths";
import { getClasses } from "@zoonk/core/schools/classes/get-classes";
import { getPeople } from "@zoonk/core/schools/people/get-people";
import { CoverShelf } from "@zoonk/learn/_components/cover";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

async function getTitle(): Promise<string> {
  const t = await getExtracted();

  return t({
    description: "Everybody at a school: its classes, students, families and staff.",
    message: "School",
  });
}

export async function generateMetadata(): Promise<Metadata> {
  return { title: await getTitle() };
}

async function Everybody({ areas, school }: CurrentSchool) {
  const t = await getExtracted();
  const { hasFamilies, id: schoolId, keepsRecords } = school;
  const ask = { query: "", schoolId, skip: 0 };

  const [classes, students, families, staff] = await Promise.all([
    areas.classes ? getClasses({ schoolId }) : null,
    getPeople({ ...ask, kind: "students" }),
    hasFamilies && keepsRecords ? getPeople({ ...ask, kind: "families" }) : null,
    getPeople({ ...ask, kind: "staff" }),
  ]);

  const found = readyOrMissing(students);

  if (found.counts.students === 0 && areas.people === "change") {
    return (
      <CoverShelf>
        <SchoolCover
          actions={
            <EnterLink href={getSetupPath(schoolId, "people")} size="lg">
              {t({
                description: "[start-button] Starts bringing a school's students.",
                message: "Start",
              })}
            </EnterLink>
          }
          line={t({
            description: "Under “Bring your students”: what a school may bring them from.",
            message: "A spreadsheet, a PDF or typed names",
          })}
          picture={getKindPicture("school")}
          title={t("Bring your students")}
        />
      </CoverShelf>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <FindField />
      <SchoolDoors
        classes={classes?.status === "ready" ? classes.data : null}
        families={families?.status === "ready" ? families.data : null}
        staff={readyOrMissing(staff)}
        students={found}
      />
    </div>
  );
}

async function Add() {
  const current = await getCurrentSchool();
  return current && canAddAnyone(current) ? <AddLink /> : null;
}

export default async function SchoolPage() {
  return (
    <SchoolRootPage
      action={
        <Suspense fallback={null}>
          <Add />
        </Suspense>
      }
      hasField
      title={await getTitle()}
    >
      <Suspense fallback={<Skeleton className="h-48 rounded-xl" />}>
        <SchoolOnly can={({ people }) => people !== undefined} next="/people">
          {(current) => <Everybody {...current} />}
        </SchoolOnly>
      </Suspense>
    </SchoolRootPage>
  );
}
