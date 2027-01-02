import { SchoolOnly } from "@/components/app/school-only";
import { ReadPage } from "@/components/library/page-skeleton";
import { PickInTitle } from "@/components/library/pick-in-title";
import { TopicUnits } from "@/components/library/topic-units";
import { getSubjectPicture } from "@/components/look/kind-stickers";
import { canUseLibrary } from "@/lib/can-open";
import { type CurrentSchool } from "@/lib/current-school";
import { getSubjectShelfPath } from "@/lib/library-paths";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getItemPath } from "@/lib/school-paths";
import { getSubjectShelf } from "@zoonk/core/schools/library/get-subject-shelf";
import { findPlace } from "@zoonk/core/schools/places/find-place";
import { readName } from "@zoonk/core/schools/places/read-name";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";

type Props = PageProps<"/[lang]/library/subjects/[key]">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t({ description: "A school's official topics.", message: "Library" }) };
}

/** A subject's year for a grade: its topics by unit. */
async function Subject({
  grade,
  school: { id: schoolId, isForGrownUps, place },
  subjectKey,
}: {
  grade: string | undefined;
  school: CurrentSchool["school"];
  subjectKey: string;
}) {
  const [t, language, answer] = await Promise.all([
    getExtracted(),
    getAppLocale(),
    getSubjectShelf({ grade, isForGrownUps, place, schoolId, subject: subjectKey }),
  ]);

  const { gradeKey, grades, subject, units } = readyOrMissing(answer);
  const { languages } = findPlace({ code: place });
  const read = (name: Record<string, string>) => readName({ language, languages, name });

  return (
    <PlaceChildPage
      action={
        <PickInTitle
          current={gradeKey}
          label={t("Grade")}
          options={grades.map(({ key, name }) => ({
            href: getSubjectShelfPath({ gradeKey: key, subjectKey }),
            key,
            name: read(name),
          }))}
        />
      }
      back={{
        href: "/library",
        label: t({ description: "A school's official topics.", message: "Library" }),
      }}
      title={read(subject.name)}
    >
      <TopicUnits
        units={units.map(({ items, name }) => ({
          name,
          topics: items.map(({ code, id, isTaught, isWritten, picture, title }) => ({
            code,
            href: getItemPath({ itemId: id }),
            id,
            isTaught,
            isWritten,
            picture: picture ?? getSubjectPicture({ languages, subjectKey }),
            title,
          })),
        }))}
      />
    </PlaceChildPage>
  );
}

async function SubjectOf({ params, searchParams }: Props) {
  const [{ key }, { grade }] = await Promise.all([params, searchParams]);
  const subjectKey = decodeURIComponent(key);

  return (
    <SchoolOnly can={canUseLibrary} next={getSubjectShelfPath({ subjectKey })}>
      {({ school }) => (
        <Subject
          grade={typeof grade === "string" ? grade : undefined}
          school={school}
          subjectKey={subjectKey}
        />
      )}
    </SchoolOnly>
  );
}

export default function SubjectPage(props: Props) {
  return (
    <ReadPage from="library">
      <SubjectOf {...props} />
    </ReadPage>
  );
}
