import { SignInGate } from "@/components/app/sign-in-gate";
import { FaceHeader } from "@/components/class/face-header";
import { AdultParts } from "@/components/people/adult-parts";
import { OfficeFamily, OfficeFile } from "@/components/people/office-parts";
import { PersonHealth } from "@/components/people/person-health";
import { StudentAway } from "@/components/student/student-away";
import { TeacherParts, hasSideColumn } from "@/components/student/teacher-parts";
import { getNewMessagePath } from "@/lib/family-paths";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getClassPath, getStudentPath } from "@/lib/school-paths";
import { getPerson } from "@zoonk/core/schools/people/get-people";
import { type SeenPerson } from "@zoonk/core/schools/people/see-person";
import { type SchoolAreas, getMyAreas } from "@zoonk/core/schools/schools/my-schools";
import { LearnLink } from "@zoonk/learn/learn-link";
import { PendingTitle, PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { buttonVariants } from "@zoonk/ui/components/button";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { isUuid } from "@zoonk/utils/uuid";
import { MessageCircleIcon } from "lucide-react";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/people/[personId]">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t({ description: "A page about one person at a school.", message: "Person" }) };
}

/** Only where somebody gets it. Without that, the family's part of the page says what's missing. */
async function WriteToFamily({
  classId,
  hears,
  personId,
}: {
  classId: string;
  hears: readonly string[] | null;
  personId: string;
}) {
  const t = await getExtracted();

  return hears === null || hears.length === 0 ? null : (
    <LearnLink
      className={buttonVariants({ size: "bar", variant: "outline" })}
      href={getNewMessagePath({ classId, personId })}
    >
      <MessageCircleIcon aria-hidden="true" data-icon="inline-start" />
      {t({
        description: "[button] Writes a message to one student's family.",
        message: "Write to their family",
      })}
    </LearnLink>
  );
}

/** What's written down of a student, for whoever may open any of it. */
function getFile({ areas, person }: { areas: SchoolAreas; person: SeenPerson }): React.ReactNode {
  const hasHealth = areas.health !== undefined && person.keepsRecords;
  const keepsPeople = areas.people === "change";

  return hasHealth || keepsPeople ? (
    <>
      {hasHealth && <PersonHealth canChange={areas.health === "change"} personId={person.id} />}
      {keepsPeople && <OfficeFile areas={areas} person={person} />}
    </>
  ) : null;
}

async function Person({ params, searchParams }: Props) {
  const [t, { personId }, { away }] = await Promise.all([getExtracted(), params, searchParams]);

  if (!isUuid(personId)) {
    notFound();
  }

  const answer = await getPerson({ personId });

  if (answer.status === "signedOut") {
    return <SignInGate next={getStudentPath(personId)} />;
  }

  const { student, ...person } = readyOrMissing(answer);

  const [areas, wide] = await Promise.all([
    getMyAreas({ schoolId: person.schoolId }),
    getMyAreas({ isWide: true, schoolId: person.schoolId }),
  ]);

  const keepsPeople = areas.people === "change";
  const [schoolClass] = student.classes;
  const isStudent = person.enrollments.length > 0;
  const hasFamily = !keepsPeople;
  const file = getFile({ areas, person });

  // The office came from everyone's list, and a teacher from the class.
  const back =
    schoolClass && !keepsPeople
      ? { href: getClassPath(schoolClass.id), label: schoolClass.name }
      : { href: "/people", label: t({ id: "schoolPeople", message: "People" }) };

  return (
    <PlaceChildPage
      actions={
        schoolClass && (
          <WriteToFamily classId={schoolClass.id} hears={student.hears} personId={personId} />
        )
      }
      back={back}
      className="gap-10"
      header={
        <FaceHeader initials={student.name.initials} name={person.name}>
          {isStudent && student.classes.map(({ name }) => name).join(", ")}
        </FaceHeader>
      }
      measure={
        isStudent && hasSideColumn({ hasFamily, hasFile: file !== null, student })
          ? undefined
          : "column"
      }
    >
      {isStudent ? (
        <TeacherParts
          away={
            schoolClass &&
            wide.attendance === "change" &&
            person.keepsRecords &&
            person.hasFamilies && (
              <StudentAway
                name={student.name.full}
                personId={personId}
                startsOpen={away !== undefined}
              />
            )
          }
          file={file}
          hasFamily={hasFamily}
          personId={personId}
          student={student}
        >
          {keepsPeople && (
            <OfficeFamily areas={areas} isReached={student.hears?.length !== 0} person={person} />
          )}
        </TeacherParts>
      ) : (
        <AdultParts areas={areas} person={person} />
      )}
    </PlaceChildPage>
  );
}

function PersonSkeleton({ back }: { back: { href: string; label: string } }) {
  return (
    <PlaceChildPage back={back} className="gap-10" title={<PendingTitle />}>
      <div aria-hidden="true" className="flex max-w-xl flex-col gap-4">
        <Skeleton className="h-4 w-24 rounded-sm" />
        <Skeleton className="h-4 rounded-sm" />
        <Skeleton className="h-4 rounded-sm" />
      </div>
    </PlaceChildPage>
  );
}

export default async function PersonPage({ params, searchParams }: Props) {
  const t = await getExtracted();

  return (
    <Suspense fallback={<PersonSkeleton back={{ href: "/today", label: t("Today") }} />}>
      <Person params={params} searchParams={searchParams} />
    </Suspense>
  );
}
