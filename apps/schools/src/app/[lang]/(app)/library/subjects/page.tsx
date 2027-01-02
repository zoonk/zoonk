import { LibraryListPage } from "@/components/library/library-list-page";
import { CardsSkeleton } from "@/components/library/page-skeleton";
import { SubjectDoors } from "@/components/library/subject-doors";
import { canUseLibrary } from "@/lib/can-open";
import { type CurrentSchool } from "@/lib/current-school";
import { OTHER_SUBJECTS_PATH } from "@/lib/library-paths";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { listLibrarySubjects } from "@zoonk/core/schools/library/get-subject-shelf";
import { findPlace } from "@zoonk/core/schools/places/find-place";
import { PictureCards } from "@zoonk/learn/_components/picture-card";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Other subjects") };
}

async function Subjects({
  school: { id: schoolId, isForGrownUps, place },
}: Pick<CurrentSchool, "school">) {
  const subjects = readyOrMissing(await listLibrarySubjects({ isForGrownUps, place, schoolId }));

  return (
    <PictureCards>
      <SubjectDoors
        languages={findPlace({ code: place }).languages}
        subjects={subjects.filter(({ isMine }) => !isMine)}
      />
    </PictureCards>
  );
}

export default async function OtherSubjectsPage() {
  const t = await getExtracted();

  return (
    <LibraryListPage
      can={canUseLibrary}
      fallback={<CardsSkeleton />}
      next={OTHER_SUBJECTS_PATH}
      title={t("Other subjects")}
    >
      {({ school }) => <Subjects school={school} />}
    </LibraryListPage>
  );
}
