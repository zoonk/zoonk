import { LibraryListPage } from "@/components/library/library-list-page";
import { CardsSkeleton } from "@/components/library/page-skeleton";
import { QuestionShelfView } from "@/components/library/question-shelf";
import { canUseLibrary } from "@/lib/can-open";
import { type CurrentSchool } from "@/lib/current-school";
import { getGradeNames } from "@/lib/grade-names";
import { getQuestionShelfPath } from "@/lib/library-paths";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getQuestionShelf } from "@zoonk/core/schools/library/get-question-shelf";
import { findPlace } from "@zoonk/core/schools/places/find-place";
import { readName } from "@zoonk/core/schools/places/read-name";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";

type Search = Pick<PageProps<"/[lang]/library/questions">, "searchParams">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return {
    title: t({
      description: "[question-label] The questions there are for a test.",
      message: "Questions",
    }),
  };
}

async function Shelf({
  school: { id: schoolId, place },
  searchParams,
}: Pick<CurrentSchool, "school"> & Search) {
  const [language, { grade, subject }] = await Promise.all([getAppLocale(), searchParams]);

  const shelf = readyOrMissing(
    await getQuestionShelf({
      grade: typeof grade === "string" ? grade : undefined,
      place,
      schoolId,
      subject: typeof subject === "string" ? subject : undefined,
    }),
  );

  const { languages } = findPlace({ code: place });

  return (
    <QuestionShelfView
      gradeNames={getGradeNames({ language, place })}
      languages={languages}
      shelf={{
        ...shelf,
        subjects: shelf.subjects.map(({ key, name }) => ({
          key,
          name: readName({ language, languages, name }),
        })),
      }}
    />
  );
}

export default async function QuestionBankPage({ searchParams }: Search) {
  const t = await getExtracted();

  return (
    <LibraryListPage
      can={canUseLibrary}
      fallback={<CardsSkeleton />}
      next={getQuestionShelfPath()}
      title={t({
        description: "[question-label] The questions there are for a test.",
        message: "Questions",
      })}
    >
      {({ school }) => <Shelf school={school} searchParams={searchParams} />}
    </LibraryListPage>
  );
}
