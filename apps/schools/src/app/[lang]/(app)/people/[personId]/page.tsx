import { AwayCover } from "@/components/absences/missing-covers";
import { SignInGate } from "@/components/app/sign-in-gate";
import { ThingHead } from "@/components/look/thing-head";
import { AdultDoors, AdultLine, Leaving, NotInYet } from "@/components/person/adult-page";
import { Alerts } from "@/components/person/alerts";
import { listParts } from "@/components/person/list-parts";
import { PersonCover } from "@/components/person/person-cover";
import { StudentMenu } from "@/components/person/person-menu";
import { type StudentDoor, StudentDoors } from "@/components/person/student-doors";
import { type ReadPerson, readPerson } from "@/lib/read-person";
import { getClassPath, getStudentPath } from "@/lib/school-paths";
import { getAbsences } from "@zoonk/core/schools/absences/get-absences";
import { getStudentDays } from "@zoonk/core/schools/attendance/get-attendance";
import { getClass } from "@zoonk/core/schools/day/get-day";
import { getSchoolWords } from "@zoonk/core/schools/schools/get-school-words";
import { CoverShelf } from "@zoonk/learn/_components/cover";
import { PersonFace } from "@zoonk/learn/_components/person-face";
import { PendingTitle, PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/people/[personId]">;

/** A teacher's own doors, and then what the office keeps. */
const DOORS = [
  "work",
  "days",
  "notes",
  "family",
  "health",
  "class",
] as const satisfies readonly StudentDoor[];

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t({ description: "A page about one person at a school.", message: "Person" }) };
}

/** How many days of this term they were away, for whoever sees them. */
async function countDaysAway(personId: string): Promise<number> {
  const answer = await getStudentDays({ personId });

  return answer.status === "ready"
    ? answer.data.days.filter(({ state }) => state === "away").length
    : 0;
}

/** Why this student isn't at school, for whoever looks after the school's absences, while nobody knows. */
async function findAway({ person, wide }: ReadPerson) {
  const answer = wide.attendance ? await getAbsences({ schoolId: person.schoolId }) : null;

  if (answer?.status !== "ready") {
    return null;
  }

  const { absences, timeZone, today } = answer.data;

  const absence = absences.find(
    ({ day, personId, state }) => personId === person.id && (day === today || state === "alarm"),
  );

  return absence ? { absence, timeZone, today } : null;
}

async function Student({ read }: { read: ReadPerson }) {
  const { areas, person } = read;
  const { id: personId, schoolId, student } = person;
  const [schoolClass] = student.classes;
  const parts = listParts(read);
  const language = await getAppLocale();

  const [away, inClass, daysAway, words] = await Promise.all([
    findAway(read),
    schoolClass && areas.marks ? getClass({ classId: schoolClass.id }) : null,
    student.may.seeAttendance ? countDaysAway(personId) : 0,
    areas.marks ? getSchoolWords({ language, schoolId }) : null,
  ]);

  return (
    <>
      {away && (
        <CoverShelf>
          <AwayCover isFirst isOwnPage schoolId={schoolId} {...away} />
        </CoverShelf>
      )}
      <Alerts alerts={student.alerts} />
      {!away && (
        <Suspense fallback={<Skeleton className="h-44 rounded-xl" />}>
          <PersonCover areas={areas} person={person} />
        </Suspense>
      )}
      <StudentDoors
        classId={schoolClass?.id}
        className={schoolClass?.name}
        daysAway={daysAway}
        doors={DOORS.filter((part) => parts.has(part))}
        isHomeSilent={student.hears?.length === 0 && areas.contacts !== "change"}
        marks={words?.marks ?? null}
        personId={personId}
        seesPapers={inClass?.status === "ready" && inClass.data.may.seePapers}
      />
    </>
  );
}

function Adult({ read: { areas, person }, read }: { read: ReadPerson }) {
  return (
    <>
      {person.jobs.length > 0 && areas.roles === "change" && (
        <Suspense fallback={null}>
          <NotInYet person={person} />
        </Suspense>
      )}
      <AdultDoors parts={listParts(read)} person={person} />
      <Leaving areas={areas} person={person} />
    </>
  );
}

/** Where they came from: the office from everybody, and a teacher from the class. */
async function getBack({ areas, isStudent, person }: ReadPerson) {
  const t = await getExtracted();
  const [schoolClass] = person.student.classes;

  if (schoolClass && areas.people !== "change") {
    return { href: getClassPath(schoolClass.id), label: schoolClass.name };
  }

  if (isStudent) {
    return {
      href: schoolClass ? `/people/students?class=${schoolClass.id}` : "/people/students",
      label: t("Students"),
    };
  }

  return person.jobs.length > 0
    ? { href: "/people/staff", label: t("Staff") }
    : { href: "/people/families", label: t("Families") };
}

async function Person({ params }: Pick<Props, "params">) {
  const { personId } = await params;
  const read = await readPerson(personId);

  if (!read) {
    return <SignInGate next={getStudentPath(personId)} />;
  }

  const { areas, isStudent, person } = read;
  const { hears } = person.student;
  const [schoolClass] = person.student.classes;

  return (
    <PlaceChildPage
      actions={
        isStudent && (
          <StudentMenu
            classId={schoolClass?.id}
            isPlaced={schoolClass !== undefined}
            keepsPeople={areas.people === "change"}
            parts={listParts(read)}
            personId={person.id}
            writes={hears !== null && hears.length > 0}
          />
        )
      }
      back={await getBack(read)}
      className="gap-6"
      header={
        <ThingHead
          art={<PersonFace isNamed person={{ id: person.id, name: person.name }} size="100%" />}
          line={
            isStudent ? (
              person.student.classes.map(({ name }) => name).join(", ")
            ) : (
              <AdultLine person={person} />
            )
          }
          title={person.name}
        />
      }
    >
      {isStudent ? <Student read={read} /> : <Adult read={read} />}
    </PlaceChildPage>
  );
}

function PersonSkeleton({ back }: { back: { href: string; label: string } }) {
  return (
    <PlaceChildPage back={back} title={<PendingTitle />}>
      <Skeleton aria-hidden="true" className="h-44 rounded-xl" />
    </PlaceChildPage>
  );
}

export default async function PersonPage({ params }: Props) {
  const t = await getExtracted();

  return (
    <Suspense fallback={<PersonSkeleton back={{ href: "/today", label: t("Today") }} />}>
      <Person params={params} />
    </Suspense>
  );
}
