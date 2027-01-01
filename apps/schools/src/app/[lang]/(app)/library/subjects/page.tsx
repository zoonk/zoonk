import { LibraryListPage } from "@/components/library/library-list-page";
import { CardsSkeleton } from "@/components/library/page-skeleton";
import { Door, Doors } from "@/components/look/doors";
import { getSubjectPicture } from "@/components/look/kind-stickers";
import { canUseLibrary } from "@/lib/can-open";
import { type CurrentSchool } from "@/lib/current-school";
import { OTHER_SUBJECTS_PATH, getSubjectShelfPath } from "@/lib/library-paths";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { listLibrarySubjects } from "@zoonk/core/schools/library/get-subject-shelf";
import { findPlace } from "@zoonk/core/schools/places/find-place";
import { readName } from "@zoonk/core/schools/places/read-name";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Other subjects") };
}

async function Subjects({ school: { id: schoolId, place } }: Pick<CurrentSchool, "school">) {
  const [language, answer] = await Promise.all([
    getAppLocale(),
    listLibrarySubjects({ place, schoolId }),
  ]);

  const subjects = readyOrMissing(answer);
  const others = subjects.filter(({ isMine }) => !isMine);
  const { languages } = findPlace({ code: place });

  return (
    <Doors>
      {others.map(({ key, name }) => (
        <Door
          key={key}
          open={{ href: getSubjectShelfPath({ subjectKey: key }) }}
          picture={getSubjectPicture({ languages, subjectKey: key })}
          title={readName({ language, languages, name })}
        />
      ))}
    </Doors>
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
