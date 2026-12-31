import { SignInGate } from "@/components/app/sign-in-gate";
import { WaitingPage } from "@/components/app/waiting-page";
import { DiaryChoices } from "@/components/diary/diary-choices";
import { DiaryPapers } from "@/components/diary/diary-papers";
import { DiaryPrint } from "@/components/diary/diary-print";
import { ExportAttendance } from "@/components/diary/export-attendance";
import { getClassPlanPath } from "@/lib/library-paths";
import { readId } from "@/lib/read-query";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getDiaryPath, getRollPath } from "@/lib/school-paths";
import { getClasses } from "@zoonk/core/schools/classes/get-classes";
import { type DiaryDocument } from "@zoonk/core/schools/diary/diary-schema";
import { getDiary } from "@zoonk/core/schools/diary/get-diary";
import { WHOLE_YEAR } from "@zoonk/core/schools/diary/whole-year";
import { readName } from "@zoonk/core/schools/places/read-name";
import { getSchoolWords } from "@zoonk/core/schools/schools/get-school-words";
import {
  ListGroup,
  ListRowBody,
  ListRowContent,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { PrintArea } from "@zoonk/print/print-area";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/classes/[classId]/diary">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return {
    title: t({
      description: "What a teacher hands in: who was there, what was taught and the grades.",
      message: "Class record",
    }),
  };
}

/** The days whose attendance isn't whole, the first one first. */
function listDaysToFinish(documents: readonly DiaryDocument[]): string[] {
  const days = documents.flatMap(({ months }) =>
    months.flatMap(({ times }) => times.flatMap(({ day, isWhole }) => (isWhole ? [] : [day]))),
  );

  return [...new Set(days)].toSorted();
}

async function Diary({ params, searchParams }: Props) {
  const [t, language, { classId: asked }, query] = await Promise.all([
    getExtracted(),
    getAppLocale(),
    params,
    searchParams,
  ]);

  const classId = readId(asked) ?? notFound();

  const answer = await getDiary({
    classId,
    classSubjectId: readId(query.subject),
    term: typeof query.term === "string" ? query.term : undefined,
  });

  if (answer.status === "signedOut") {
    return <SignInGate next={getDiaryPath({ classId })} />;
  }

  const diary = readyOrMissing(answer) ?? notFound();
  const { className, documents, languages, schoolId, shownSubjectId, shownTerm, subjects } = diary;

  const [listed, found] = await Promise.all([
    diary.mayPrintAll ? getClasses({ schoolId }) : null,
    getSchoolWords({ language, schoolId }),
  ]);

  const words = found ?? notFound();

  const toChoice = ({ key, name }: { key: string; name: Record<string, string> }) => ({
    key,
    name: readName({ language, languages, name }),
  });

  const subjectChoices = subjects.map(({ id, name }) => toChoice({ key: id, name }));
  const toFinish = listDaysToFinish(documents);
  const [firstToFinish] = toFinish;

  return (
    <PlaceChildPage
      actions={
        documents.length > 0 && (
          <>
            {diary.mayExport && (
              <ExportAttendance
                classId={classId}
                className={className}
                subjectId={shownSubjectId}
                subjects={subjectChoices}
                term={shownTerm}
              />
            )}
            <DiaryPrint
              allClassIds={
                listed?.status === "ready" ? listed.data.classes.map(({ id }) => id) : []
              }
              className={className}
              termKey={shownTerm === WHOLE_YEAR ? "" : shownTerm}
            />
          </>
        )
      }
      back={{ href: getClassPlanPath(classId), label: className }}
      title={words.diary}
    >
      <DiaryChoices
        allSubjects={t({
          description: "[option] Every subject a teacher teaches in a class.",
          message: "All subjects",
        })}
        classId={classId}
        shown={{ subjectId: shownSubjectId, termKey: shownTerm }}
        subjectLabel={words.subject}
        subjects={subjectChoices}
        termLabel={words.term}
        terms={[
          ...diary.terms.map((term) => toChoice(term)),
          { key: WHOLE_YEAR, name: words.year },
        ]}
      />
      {firstToFinish && diary.mayTakeAttendance && (
        <ListGroup>
          <ListRowLink href={getRollPath({ classId, day: firstToFinish })}>
            <ListRowBody>
              <ListRowContent>
                <ListRowTitle>
                  {t(
                    "{count, plural, one {# day of attendance to finish} other {# days of attendance to finish}}",
                    { count: toFinish.length },
                  )}
                </ListRowTitle>
              </ListRowContent>
            </ListRowBody>
          </ListRowLink>
        </ListGroup>
      )}
      {documents.length > 0 ? (
        <PrintArea key={`${shownSubjectId}:${shownTerm}`} onScreen="paper">
          <DiaryPapers facts={diary} />
        </PrintArea>
      ) : (
        <p className="text-muted-foreground text-sm">{t("Nothing to print yet")}</p>
      )}
    </PlaceChildPage>
  );
}

export default function DiaryPage(props: Props) {
  return (
    <Suspense fallback={<WaitingPage from="classes" />}>
      <Diary {...props} />
    </Suspense>
  );
}
