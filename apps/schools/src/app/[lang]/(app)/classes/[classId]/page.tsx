import { SignInGate } from "@/components/app/sign-in-gate";
import { ClassDoors } from "@/components/class/class-doors";
import { ClassHere } from "@/components/class/class-here";
import { ClassMenu } from "@/components/class/class-menu";
import { ClassPageSkeleton } from "@/components/class/class-page-skeleton";
import { NextCover } from "@/components/class/next-cover";
import { countStuck } from "@/components/class/read-stuck";
import { type MissingStep, SetupCover } from "@/components/class/setup-cover";
import { LanguageClassCover } from "@/components/language/language-class-cover";
import { SubjectPicture } from "@/components/look/picture";
import { SubjectRow } from "@/components/look/subject-row";
import { ThingHead } from "@/components/look/thing-head";
import { getAddSubjectPath } from "@/lib/class-paths";
import { readId } from "@/lib/read-query";
import { getClassPath } from "@/lib/school-paths";
import { getClassSetup } from "@zoonk/core/schools/classes/get-classes";
import { getClass, getToday } from "@zoonk/core/schools/day/get-day";
import { type SeenClass } from "@zoonk/core/schools/day/see-class";
import { readName } from "@zoonk/core/schools/places/read-name";
import { getSchoolWords } from "@zoonk/core/schools/schools/get-school-words";
import { getMyAreas } from "@zoonk/core/schools/schools/my-schools";
import { listComingLessons } from "@zoonk/core/schools/teaching/get-plan-list";
import { getClassStages } from "@zoonk/core/schools/writing/get-writing";
import { CoverShelf } from "@zoonk/learn/_components/cover";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { isUuid } from "@zoonk/utils/uuid";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/classes/[classId]">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t({ description: "A page about one class.", message: "Class" }) };
}

/** A teacher's own day in this class. Null for whoever only looks after it. */
async function readDay({ id, schoolId, taught }: Pick<SeenClass, "id" | "schoolId" | "taught">) {
  if (!taught.some(({ isMine }) => isMine)) {
    return null;
  }

  const [today, coming] = await Promise.all([getToday(), listComingLessons({ classId: id })]);

  return today.status === "ready"
    ? {
        asOf: today.data.asOf,
        coming: coming.filter(({ classSubjectId }) =>
          taught.some((subject) => subject.isMine && subject.id === classSubjectId),
        ),
        meetings: today.data.meetings.filter(({ classId }) => classId === id),
        school: today.data.schools.find((school) => school.id === schoolId),
        toCheck: today.data.toCheck.find(({ classId }) => classId === id)?.subjects ?? [],
      }
    : null;
}

type ClassDay = Awaited<ReturnType<typeof readDay>>;

/** A lesson of one subject, or one that stands for the whole class. */
function isOf(subjectId: string, { classSubjectId }: { classSubjectId: string | null }): boolean {
  return classSubjectId === null || classSubjectId === subjectId;
}

/** What a class still lacks, for whoever can say it: who's in it, what it learns, then when it meets. */
async function findMissing({ id, may, students }: SeenClass): Promise<MissingStep | null> {
  const setup = may.changeClass ? await getClassSetup({ classId: id }) : null;

  if (setup?.status !== "ready") {
    return null;
  }

  const { subjects, takesNames } = setup.data;

  if (takesNames && students.length === 0) {
    return "students";
  }

  if (subjects.length === 0) {
    return "subjects";
  }

  return subjects.every(({ meets }) => meets.length === 0) ? "hours" : null;
}

/** The subject the page is about: the one asked for, or else the one that's on or comes next. */
function pickSubject({
  asked,
  day,
  subjects,
}: {
  asked: string | undefined;
  day: ClassDay;
  subjects: SeenClass["subjects"];
}) {
  const now = day ? Date.parse(day.asOf) : 0;
  const ahead = day?.meetings.find(({ endsAt }) => endsAt && Date.parse(endsAt) > now);
  const next = ahead?.classSubjectId ?? day?.coming[0]?.classSubjectId;

  return (
    subjects.find(({ id }) => id === asked) ?? subjects.find(({ id }) => id === next) ?? subjects[0]
  );
}

function countToCheck(day: ClassDay, subjectId: string | undefined): number {
  return day?.toCheck.find(({ classSubjectId }) => classSubjectId === subjectId)?.count ?? 0;
}

/** What's next in the subject the page is about, for whoever teaches it. A language's is its week, for anybody who may see it. */
async function ClassCover({
  day,
  seen: { id: classId, languages, name },
  subject,
}: {
  day: ClassDay;
  seen: SeenClass;
  subject: SeenClass["subjects"][number];
}) {
  const language = await getAppLocale();
  const { id, isLanguage, key } = subject;

  if (isLanguage) {
    return (
      <CoverShelf className="hidden has-data-[slot=cover]:block">
        <LanguageClassCover classSubjectId={id} />
      </CoverShelf>
    );
  }

  return (
    day && (
      <NextCover
        asOf={day.asOf}
        classId={classId}
        coming={day.coming.filter((one) => isOf(id, one))}
        meetings={day.meetings.filter((one) => isOf(id, one))}
        name={name}
        school={day.school}
        subject={{
          id,
          key,
          languages,
          name: readName({ language, languages, name: subject.name }),
        }}
      />
    )
  );
}

/** What the class still lacks, or else what's next in it. */
function TopCover({
  day,
  missing,
  seen,
  subject,
}: {
  day: ClassDay;
  missing: MissingStep | null;
  seen: SeenClass;
  subject: SeenClass["subjects"][number] | undefined;
}) {
  // A language is practiced at home, so its minutes come before its hours.
  if (missing && !(missing === "hours" && subject?.isLanguage)) {
    return <SetupCover classId={seen.id} missing={missing} name={seen.name} />;
  }

  return subject ? <ClassCover day={day} seen={seen} subject={subject} /> : null;
}

/** For whoever teaches several there: the page is about one at a time. */
async function Subjects({
  current,
  seen: { id: classId, languages, may, subjects },
}: {
  current: string;
  seen: SeenClass;
}) {
  const [t, language] = await Promise.all([getExtracted(), getAppLocale()]);

  return (
    <SubjectRow
      add={
        may.changeClass
          ? { href: getAddSubjectPath(classId), label: t("Add a subject") }
          : undefined
      }
      current={current}
      label={t("Subjects")}
      subjects={subjects.map(({ id, key, name }) => ({
        href: getClassPath(classId, id),
        id,
        name: readName({ language, languages, name }),
        picture: <SubjectPicture languages={languages} subjectKey={key} />,
      }))}
    />
  );
}

async function Class({ params, searchParams }: Props) {
  const [t, language, { classId }, query] = await Promise.all([
    getExtracted(),
    getAppLocale(),
    params,
    searchParams,
  ]);

  const gradeKey = typeof query.grade === "string" ? query.grade : null;
  const answer = isUuid(classId) ? await getClass({ classId }) : notFound();

  if (answer.status === "signedOut") {
    return <SignInGate next={getClassPath(classId, readId(query.subject), gradeKey)} />;
  }

  if (answer.status !== "ready") {
    notFound();
  }

  const { data: seen } = answer;
  const { name, schoolId, students, subjects } = seen;
  const attendance = students.length > 0 ? seen.attendance : null;

  const [day, missing, stuck, stages, words, { exports }] = await Promise.all([
    readDay(seen),
    findMissing(seen),
    countStuck(seen),
    getClassStages({ classId }),
    getSchoolWords({ language, schoolId }),
    getMyAreas({ isWide: true, schoolId }),
  ]);

  const subject = pickSubject({ asked: readId(query.subject), day, subjects });

  return (
    <PlaceChildPage
      actions={<ClassMenu mayExport={exports === "change"} seen={seen} />}
      back={{
        href: "/classes",
        label: t({ description: "The groups of students a school teaches.", message: "Classes" }),
      }}
      header={
        <ThingHead
          readout={
            attendance && (
              <ClassHere
                attendance={attendance}
                classId={classId}
                isAsked={day !== null && !subject?.isLanguage}
              />
            )
          }
          title={name}
        />
      }
    >
      {day && subject && subjects.length > 1 && <Subjects current={subject.id} seen={seen} />}
      <TopCover day={day} missing={missing} seen={seen} subject={subject} />
      <ClassDoors
        gradeKey={gradeKey}
        isLearningToWrite={stages.status === "ready" && stages.data !== null}
        marks={words?.marks ?? null}
        seen={seen}
        stuck={stuck}
        subjectId={subject?.id}
        toCheck={countToCheck(day, subject?.id)}
      />
    </PlaceChildPage>
  );
}

export default function ClassRoute(props: Props) {
  return (
    <Suspense fallback={<ClassPageSkeleton />}>
      <Class {...props} />
    </Suspense>
  );
}
